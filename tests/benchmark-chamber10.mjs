// Run with npm run benchmark:chamber10. CHROME can select a Chromium executable.
// M2_AUDIT=before|after selects the all-chamber Low/High audit and showcase captures.
// The CDP harness injects the test controls in the isolated browser session only.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {createServer} from 'vite'

const output = process.env.TMPDIR_BENCH || '/tmp'
const host = 'http://127.0.0.1:5179'
const server = await createServer({server: {host: '127.0.0.1', port: 5179, strictPort: true, hmr: false, watch: null}})
const profile = await mkdtemp(join(tmpdir(), 'shutter-logic-'))
let chrome, ws
async function until(check) {
  for (let i=0; i<300; i++) {
    const result = await check()
    if (result) return result
    await delay(150)
  }
  throw Error('Timed out waiting for Chrome or the chamber')
}

// This function is stringified and inserted into start(), after scene warm-up.
function installControls() {
  window.benchmark = {
    eye, r, scene, assets, gun, view, level, halfFloat: T.HalfFloatType,
    stop() {
      cancelAnimationFrame(animationFrame)
      render(prev+1000/60)
      cancelAnimationFrame(animationFrame)
    },
    pose(x,z,tx,ty,tz,y=3.405) {
      sim.player.setTranslation({x,y,z},true)
      sim.player.setLinvel({x:0,y:0,z:0},true)
      sim.previousEye.copy(sim.eye())
      const v = new T.Vector3(tx,ty,tz).sub(sim.eye()).normalize()
      yaw = Math.atan2(-v.x,-v.z)
      pitch = Math.asin(v.y)
      pose()
    },
    linkSurveyedPanels() {
      for (const [i,key] of ['blue','red'].entries()) {
        const panel = level.panels[i]
        sim.gates[key] = {panel,center:new T.Vector3(...panel.origin)}
        gateDisplay.set(key,sim.gates[key],-1)
      }
      sim.funnels.trace(sim.gates)
      sim.bridges.update(sim.gates)
      return sim.funnels.segments.length
    },
    route(name) {
      const [p,q] = level.panels
      // The surveyed panels are perpendicular. Use a synthetic opposing pair
      // on the bridge to exercise repeated recursion without changing the level.
      const opposing = {...q, origin:[5,3.65,7], normal:[0,0,-1], right:[-1,0,0]}
      for (const [key,panel] of [['blue',p],['red',name === 'opposing' ? opposing : q]]) {
        sim.gates[key] = name === 'none' ? null : {panel,center:new T.Vector3(...panel.origin)}
        gateDisplay.set(key,sim.gates[key],-1)
      }
      if (name === 'none') this.pose(5.5,9.4,7,3.65,0)
      else this.pose(5,name === 'near' ? .095 : 3.4,5,3.65,0)
    },
    draw() { drawPlayFrame(1/60,performance.now()) },
  }
}

async function measure() {
  const {r,eye,draw} = window.benchmark
  const gl = r.getContext()
  const batches = {}, frames = []
  for (let i=0;i<12;i++) draw()
  const original = r.render
  const count = 90
  try {
    r.render = function(scene,camera) {
      const target = r.getRenderTarget()
      const label = camera.userData.deckReflection ? 'mirror' : camera.userData.portalViewport ? 'portal '+camera.userData.portalDepth
        : camera === eye ? 'scene' : camera.isPerspectiveCamera ? 'gun'
        : target?.texture.name === 'Deck blur' ? 'mirror blur X' : target?.texture.name === 'Deck reflection' ? 'mirror blur Y'
        : target?.texture.name || (target ? 'post intermediate' : 'output')
      const b = batches[label] ??= {draws:0,triangles:0,cpuMs:0}
      const calls = r.info.render.calls, triangles = r.info.render.triangles, start = performance.now()
      original.call(this,scene,camera)
      b.cpuMs += performance.now()-start
      b.draws += r.info.render.calls-calls
      b.triangles += r.info.render.triangles-triangles
    }
    let previous = await new Promise(requestAnimationFrame)
    for (let i=0;i<count;i++) {
      draw()
      const now = await new Promise(requestAnimationFrame)
      frames.push(now-previous)
      previous = now
    }
  } finally { r.render = original }
  for (const pass of Object.values(batches))
    for (const key of Object.keys(pass)) pass[key] = Math.round(pass[key]*100/count)/100
  frames.sort((a,b)=>a-b)
  return {passes:batches, p50:frames[44], p95:frames[85], gl:gl.getError()}
}

function countNonfinite() {
  const {r,gun,draw} = window.benchmark
  const original = r.render
  let invalid = 0
  try {
    r.render = function(scene,camera) {
      original.call(this,scene,camera)
      const rt = r.getRenderTarget()
      if (scene !== gun.scene || rt?.texture.type !== window.benchmark.halfFloat) return
      const data = new Uint16Array(rt.width*rt.height*4)
      r.readRenderTargetPixels(rt,0,0,rt.width,rt.height,data)
      for (const half of data) if ((half & 0x7c00) === 0x7c00) invalid++
    }
    draw()
  } finally { r.render = original }
  return invalid
}

function textureBytes() {
  const {scene,assets} = window.benchmark
  const textures = new Set()
  scene.traverse(node => {
    for (const mat of [node.material].flat().filter(Boolean)) {
      for (const key of ['map','roughnessMap','normalMap','lightMap']) {
        if (mat[key]?.isCompressedTexture) textures.add(mat[key])
      }
    }
  })
  if (assets.directionMap.value) textures.add(assets.directionMap.value)
  return [...textures].reduce((sum,t) => sum+t.mipmaps.reduce((s,m)=>s+m.data.byteLength,0),0)
}
try {
  await server.listen()
  chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
    '--headless=new','--use-gl=angle','--use-angle=metal','--remote-debugging-port=0',
    '--user-data-dir='+profile,'--window-size=1440,900','--no-first-run','about:blank',
  ], {stdio:'ignore'})
  const port = (await until(()=>readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>null))).split('\n')[0]
  const tab = (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page')
  ws = new WebSocket(tab.webSocketDebuggerUrl)
  await once(ws,'open')
  let serial=0
  const pending = new Map(), errors = []
  function cmd(method,params={}) {
    return new Promise((resolve,reject)=>{
      pending.set(++serial,[resolve,reject])
      ws.send(JSON.stringify({id:serial,method,params}))
    })
  }
  async function evaluate(expression) {
    const result = await cmd('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
    return result.result.value
  }
  async function inject({requestId,request}) {
    const source = await (await fetch(request.url)).text()
    const marker = 'const observer = new ResizeObserver(resize);'
    if (!source.includes(marker)) throw Error('Game initialization hook changed')
    const code = source.replace(marker,'('+installControls.toString()+')();\n'+marker)
    await cmd('Fetch.fulfillRequest',{requestId,responseCode:200,
      responseHeaders:[{name:'Content-Type',value:'application/javascript'}],
      body:Buffer.from(code).toString('base64')})
  }
  ws.onmessage = event => {
    const {id,method,params,result,error} = JSON.parse(event.data)
    if (id) {
      const [resolve,reject] = pending.get(id)
      pending.delete(id)
      if (error) reject(Error(error.message))
      else resolve(result)
    } else if (method === 'Fetch.requestPaused') void inject(params).catch(err=>errors.push(err.message))
    else if (method === 'Runtime.exceptionThrown' || method === 'Runtime.consoleAPICalled' && params.type === 'error' ||
      method === 'Log.entryAdded' && (params.entry.level === 'error' || /GL_INVALID|WebGL:.*INVALID/.test(params.entry.text)))
      errors.push(params)
  }
  await Promise.all(['Page.enable','Log.enable','Runtime.enable'].map(m=>cmd(m)))
  await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.compiles=0;
    const compile=WebGL2RenderingContext.prototype.compileShader;
    WebGL2RenderingContext.prototype.compileShader=function(shader){window.compiles++;compile.call(this,shader)}`})
  await cmd('Fetch.enable',{patterns:[{urlPattern:'*/src/main.ts*'}]})
  await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
  async function load(id,tier) {
    await cmd('Page.navigate',{url:host+'/?chamber=chamber'+id+'&quality='+tier})
    await until(()=>evaluate("!!window.benchmark && !document.querySelector('#enter')?.disabled"))
    await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
  }
  async function capture(name) {
    const {data} = await cmd('Page.captureScreenshot',{format:'png'})
    await writeFile(join(output,(process.env.M2_AUDIT ? 'm2-' : 'm1-ch10-')+name+'.png'),Buffer.from(data,'base64'))
  }
  if (process.env.M2_AUDIT) {
    const report = {rooms:{}, errors}
    // [player X, Z, target X, Y, Z, body centre Y] in surveyed room metres.
    const angles = {
      '01':[2.6,7.6,10.7,2.5,1.3,.905],
      '02':[15.6,6.4,6.1,6.2,4.9,10.105],
      '06':[4.2,7.15,3.9,5,11.85,4.455],
      '07':[3.1,6,14.4,6.6,4.4,3.405],
      '09':[6.6,8.9,4.6,2.1,.2,.905],
      '11':[1.2,15.2,14,5,7.9,3.405],
    }
    const loaded = new Set()
    await cmd('Network.enable')
    ws.addEventListener('message', event => {
      const {method,params} = JSON.parse(event.data)
      if (method !== 'Network.responseReceived') return
      if (params.response.status >= 400) errors.push([params.response.status,params.response.url])
      else loaded.add(new URL(params.response.url).pathname)
    })
    for (const id of (process.env.M2_ROOMS || '01 02 03 04 05 06 07 08 09 10 11').split(' ')) {
      const glb = await readFile('public/assets/chamber'+id+'.glb')
      const doc = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
      const primitives = doc.meshes.flatMap(mesh => mesh.primitives)
      const triangles = primitives.reduce((sum,p) => sum+doc.accessors[p.indices].count/3,0)
      report.rooms[id] = {}
      for (const tier of ['low','high']) {
        loaded.clear()
        await load(id,tier)
        const start = await evaluate('window.compiles')
        const result = await evaluate(`(() => {
          const {r,view,stop,draw} = benchmark
          view('play');stop()
          r.info.autoReset=false
          r.info.reset()
          draw()
          return {draws:r.info.render.calls,ktxBytes:(${textureBytes})()}
        })()`)
        if (process.env.M2_AUDIT === 'after') {
          const stem = '/assets/chamber'+id
          for (const suffix of ['-light.ktx2','-hardware.json','-samples.json'])
            if (!loaded.has(stem+suffix)) errors.push('Missing request '+stem+suffix)
          if (loaded.has(stem+'-dir.ktx2') !== (tier === 'high')) errors.push('Direction atlas tier mismatch '+id+' '+tier)
        }
        result.triangles = triangles
        result.primitives = primitives.length
        const segments = await evaluate('const segments=benchmark.linkSurveyedPanels();benchmark.draw();segments')
        if (id === '11') {
          if (segments !== 2) errors.push('Expected a funnel through the linked portals')
          if (process.env.M2_AUDIT === 'after') {
            const radii = await evaluate(`benchmark.scene.children.filter(mesh => mesh.visible && mesh.material?.uniforms?.mouth)
              .map(mesh => Math.min(mesh.material.uniforms.mouth.value.x,mesh.material.uniforms.mouth.value.y)*mesh.scale.x)`)
            if (radii.length !== 2 || radii.some(radius => !(radius > 0 && radius < .77)))
              errors.push('Funnel outside portal rim: '+JSON.stringify(radii))
            result.funnelMouthRadii = radii
          }
        }
        if (angles[id]) await evaluate('benchmark.pose('+angles[id].join(',')+');for(let frame=0;frame<32;frame++) benchmark.draw()')
        result.gl = await evaluate('benchmark.r.getContext().getError()')
        result.compiles = await evaluate('window.compiles')-start
        report.rooms[id][tier] = result
        if (process.env.M2_AUDIT === 'after' && angles[id] && (tier === 'high' || id === '01'))
          await capture('ch'+id+(tier === 'low' ? '-low' : ''))
        console.log(id,tier,JSON.stringify(result))
      }
    }
    await writeFile(join(output,'m2-'+process.env.M2_AUDIT+'.json'),JSON.stringify(report,null,2))
    if (errors.length || Object.values(report.rooms).some(room=>Object.values(room).some(r=>r.gl || r.compiles))) throw Error('Room audit failed')
  } else {
    const report = {gpu:null,tiers:{},smoke:{},errors}
    for (const tier of ['low','medium','high','ultra']) {
      await load('10',tier)
      report.gpu ??= await evaluate("(()=>{const gl=benchmark.r.getContext();return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()")
      if (tier === 'high') await capture('menu')
      const start = await evaluate('window.compiles')
      await evaluate("benchmark.view('play');benchmark.stop();benchmark.r.info.autoReset=false")
      const result = report.tiers[tier] = {textureBytes:await evaluate('('+textureBytes+')()'), routes:{}}
      for (const name of ['none','linked','near','opposing']) {
        await evaluate('benchmark.route('+JSON.stringify(name)+')')
        result.routes[name] = await evaluate('('+measure+')()')
        if (tier !== 'low')
          result.routes[name].nonfiniteChannels = await evaluate('('+countNonfinite+')()')
        console.log(tier,name,JSON.stringify(result.routes[name]))
        if (tier === 'low' && name === 'none') await capture('low')
        if (tier === 'high' && name === 'none') {
          await evaluate('benchmark.pose(17.4,13.4,19.6,4.3,2.4);benchmark.draw()')
          await capture('high')
        }
        if (tier === 'high' && name === 'linked') {
          await evaluate('benchmark.pose(21.4,5.3,24,3.65,5);benchmark.draw()')
          await capture('portal')
        }
      }
      result.postLoadCompiles = await evaluate('window.compiles')-start
    }
    for (let i=1;i<=11;i++) {
      await load(String(i).padStart(2,'0'),'medium')
      report.smoke[i] = await evaluate("benchmark.view('play');benchmark.stop();benchmark.draw();benchmark.r.getContext().getError()")
    }
    await load('10','low')
    await evaluate("import('/src/scene/quality.ts').then(q=>q.setQualityPreference('high'))")
    await until(()=>evaluate('!!benchmark.assets.directionMap.value'))
    for (const next of ['chamber01','chamber10']) {
      await evaluate("document.querySelector('[data-chamber=\""+next+"\"]').click()")
      await until(()=>evaluate("benchmark.level.id === '"+next+"'"))
    }
    report.livePreference = await evaluate("localStorage.getItem('portal3.quality')")
    if (report.livePreference !== 'high') errors.push('Preference was lost during the chamber switch')
    await writeFile(join(output,'m1-ch10-benchmark.json'),JSON.stringify(report,null,2)+'\n')
    if (errors.length || Object.values(report.smoke).some(Boolean) ||
      Object.values(report.tiers).some(t=>t.postLoadCompiles || Object.values(t.routes).some(route=>route.gl || route.nonfiniteChannels)))
      throw Error('Verification failed. See '+join(output,'m1-ch10-benchmark.json'))
  }
} finally {
  ws?.close()
  if (chrome?.pid && chrome.exitCode === null) {
    const done = once(chrome,'exit')
    chrome.kill('SIGTERM')
    await done
  }
  await server.close()
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100})
}
