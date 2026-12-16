import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const source='assets/icon-master.png';
for(const [density,size] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192})){
 const dir=`android/app/src/main/res/mipmap-${density}`;mkdirSync(dir,{recursive:true});
 for(const name of ['ic_launcher','ic_launcher_round'])execFileSync('convert',[source,'-resize',`${size}x${size}`,`${dir}/${name}.png`]);
 execFileSync('convert',[source,'-resize',`${Math.round(size*1.5)}x${Math.round(size*1.5)}`,'-background','#061372','-gravity','center','-extent',`${Math.round(size*2.25)}x${Math.round(size*2.25)}`,`${dir}/ic_launcher_foreground.png`]);
}
for(const name of ['ic_launcher','ic_launcher_round']){
 const dir='android/app/src/main/res/mipmap-anydpi-v26';mkdirSync(dir,{recursive:true});
 writeFileSync(`${dir}/${name}.xml`,'<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>\n');
}
writeFileSync('android/app/src/main/res/values/ic_launcher_background.xml','<resources><color name="ic_launcher_background">#061372</color></resources>\n');
execFileSync('convert',[source,'-resize','192x192','www/icon.png']);
// Sync has already copied www; keep the packaged offline icon in step.
execFileSync('convert',[source,'-resize','192x192','android/app/src/main/assets/public/icon.png']);
