import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
const config=JSON.parse(readFileSync('capacitor.config.json'));
test('uses only the current Sites origin and separate app identity',()=>{assert.equal(config.server.url,'https://fuad-farm-marketplace.adilabdu52.chatgpt.site');assert.equal(config.appId,'com.fuad.esmart');assert.equal(config.server.cleartext,false);assert.equal(config.android.allowMixedContent,false);assert.equal(config.plugins.SystemBars.insetsHandling,'native');assert.equal(config.server.allowNavigation,undefined)});
test('offline page retries the current marketplace',()=>assert.match(readFileSync('www/offline.html','utf8'),/href="https:\/\/fuad-farm-marketplace.adilabdu52.chatgpt.site\//));
