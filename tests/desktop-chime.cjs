const { _electron } = require('playwright');
const fs = require('fs/promises'), path = require('path'), os = require('os'), assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
(async () => {
  for (const phase of ['focus', 'short', 'long']) {
    const data = await fs.mkdtemp(path.join(os.tmpdir(), 'mikel-chime-'));
    let app;
    try {
      await fs.writeFile(path.join(data,'study.json'), JSON.stringify({schemaVersion:2,tasks:[],records:[],rounds:[],cycle:0,settings:{focus:25,short:5,long:15,theme:'dark',dynamicGlass:false,backgroundId:'snow'},timer:{phase,duration:2,remaining:2,running:false,anchor:0,taskId:null,taskName:''}}));
      app=await _electron.launch({executablePath:process.env.MIKEL_PACKAGED_EXE || path.join(root,'node_modules/electron/dist/electron.exe'),args:process.env.MIKEL_PACKAGED_EXE?[]:[root],env:{...process.env,STILLROOM_TEST_DATA:data}});
      const p=await app.firstWindow(); await p.locator('.timer-controls .start').waitFor();
      await p.evaluate(()=>{window.chimes=0;window.chimeEnded=0;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.src.endsWith('complete.wav')){window.chimes++;this.addEventListener('ended',()=>window.chimeEnded++,{once:true});}return play.call(this);};});
      await p.locator('.timer-controls .start').click();
      await p.waitForFunction(()=>window.chimeEnded===1,{},{timeout:10000});
      await p.waitForTimeout(1200);
      assert.equal(await p.evaluate(()=>window.chimes),1);
      assert.equal(await p.locator('.toast').count(),1);
    } finally {if(app)await app.close();await fs.rm(data,{recursive:true,force:true});}
  }
  console.log('PASS: focus, short and long break each play the offline chime to completion exactly once.');
})().catch(e=>{console.error(e);process.exitCode=1;});
