package com.fuad.esmart;

import static org.junit.Assert.*;
import static androidx.test.espresso.Espresso.onView;
import static androidx.test.espresso.action.ViewActions.swipeUp;
import static androidx.test.espresso.matcher.ViewMatchers.isAssignableFrom;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.webkit.WebView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class MarketplaceTest {
    private String js(ActivityScenario<MainActivity> scenario, String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        scenario.onActivity(activity -> activity.appWebView().evaluateJavascript(script, value -> {
            result.set(value); done.countDown();
        }));
        assertTrue("JavaScript response", done.await(5, TimeUnit.SECONDS));
        return result.get();
    }
    private void ready(ActivityScenario<MainActivity> scenario, String condition) throws Exception {
        for (int i=0;i<60;i++) {
            if ("true".equals(js(scenario,condition))) return;
            Thread.sleep(500);
        }
        screenshot("failure-state");
        fail("Marketplace layout not ready: " + condition + "; state="+js(scenario,"JSON.stringify({url:location.origin+location.pathname,text:document.body.innerText.slice(0,300)})"));
    }
    private int height(ActivityScenario<MainActivity> scenario) {
        AtomicInteger height = new AtomicInteger();
        scenario.onActivity(activity -> height.set(activity.appWebView().getHeight()));
        return height.get();
    }
    private int ime(ActivityScenario<MainActivity> scenario) {
        AtomicInteger bottom = new AtomicInteger();
        scenario.onActivity(activity -> {
            var insets = ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
            if (insets != null && insets.isVisible(WindowInsetsCompat.Type.ime())) {
                bottom.set(insets.getInsets(WindowInsetsCompat.Type.ime()).bottom);
            }
        });
        return bottom.get();
    }
    private void tap(ActivityScenario<MainActivity> scenario, String selector) throws Exception {
        js(scenario,"document.querySelector('"+selector+"').scrollIntoView({block:'center',behavior:'instant'})");
        Thread.sleep(300);
        JSONArray point = new JSONArray(js(scenario,"(()=>{const r=document.querySelector('"+selector+"').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,innerWidth]})()"));
        AtomicReference<float[]> screen = new AtomicReference<>();
        scenario.onActivity(activity -> {
            int[] origin = new int[2];activity.appWebView().getLocationOnScreen(origin);
            float scale = activity.appWebView().getWidth()/(float)point.optDouble(2);
            screen.set(new float[]{origin[0]+(float)point.optDouble(0)*scale,origin[1]+(float)point.optDouble(1)*scale});
        });
        long now=SystemClock.uptimeMillis();float[] p=screen.get();
        MotionEvent down=MotionEvent.obtain(now,now,MotionEvent.ACTION_DOWN,p[0],p[1],0);
        MotionEvent up=null;
        try {
            var automation=InstrumentationRegistry.getInstrumentation().getUiAutomation();
            assertTrue("Tap down",automation.injectInputEvent(down,true));
            SystemClock.sleep(80);
            up=MotionEvent.obtain(now,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,p[0],p[1],0);
            assertTrue("Tap up",automation.injectInputEvent(up,true));
        } finally { down.recycle();if(up!=null)up.recycle(); }
        ready(scenario,"document.activeElement===document.querySelector('"+selector+"')");
        for (int i=0;i<30&&ime(scenario)==0;i++) Thread.sleep(300);
        assertTrue("A real software keyboard must be open",ime(scenario)>0);
        Thread.sleep(700);
    }
    private void screenshot(String name) throws Exception {
        var instrumentation=InstrumentationRegistry.getInstrumentation();
        File directory=new File(instrumentation.getTargetContext().getExternalFilesDir(null),"native-proof");
        assertTrue(directory.isDirectory()||directory.mkdirs());
        Bitmap image=instrumentation.getUiAutomation().takeScreenshot();assertNotNull(image);
        try(FileOutputStream output=new FileOutputStream(new File(directory,name+".png"))) {
            assertTrue(image.compress(Bitmap.CompressFormat.PNG,100,output));
        } finally { image.recycle(); }
    }
    private void layout(ActivityScenario<MainActivity> scenario) throws Exception {
        assertEquals("No horizontal page clipping","true",js(scenario,"document.documentElement.scrollWidth<=innerWidth+1"));
        assertEquals("Bottom navigation visible","true",js(scenario,"(()=>{const r=document.querySelector('.fuad-mobile-bottom-nav').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})()"));
    }
    @Test public void marketplaceSmallScreenKeyboardBackAndOffline() throws Exception {
        try(ActivityScenario<MainActivity> scenario=ActivityScenario.launch(MainActivity.class)) {
            ready(scenario,"window.__fuadNativeLayout===true && !!document.querySelector('.fuad-mobile-bottom-nav')");
            assertEquals("\"https://fuad-farm-marketplace.adilabdu52.chatgpt.site\"",js(scenario,"location.origin"));
            layout(scenario);
            screenshot("01-marketplace-small");
            assertEquals("Full language name fits the small-screen control","true",js(scenario,"(()=>{const s=document.querySelector('.mobile-header-language'),c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(s).font;return c.measureText(s.options[s.selectedIndex].text).width<s.clientWidth-24})()"));
            js(scenario,"document.querySelector('.fuad-mobile-bottom-nav a[href=\"/post\"]').click()");
            ready(scenario,"location.pathname==='/post' && !!document.querySelector('input[type=email]') && window.__fuadNativeLayout===true");
            layout(scenario);screenshot("02-post-login");
            int original=height(scenario);
            tap(scenario,"input[type=email]");
            float density=InstrumentationRegistry.getInstrumentation().getTargetContext().getResources().getDisplayMetrics().density;
            assertTrue("Keyboard space is only subtracted once",original-height(scenario)<=ime(scenario)+96*density);
            ready(scenario,"document.documentElement.classList.contains('fuad-native-keyboard')");
            assertEquals("Tabs hide while typing","\"none\"",js(scenario,"getComputedStyle(document.querySelector('.fuad-mobile-bottom-nav')).display"));
            screenshot("03-email-keyboard");
            tap(scenario,"input[type=password]");screenshot("04-password-keyboard");
            js(scenario,"document.querySelector('button[type=submit]').scrollIntoView({block:'center',behavior:'instant'})");
            ready(scenario,"(()=>{const r=document.querySelector('button[type=submit]').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()");
            screenshot("05-submit-reachable");
            scenario.onActivity(a->WindowCompat.getInsetsController(a.getWindow(),a.appWebView()).hide(WindowInsetsCompat.Type.ime()));
            for(int i=0;i<30&&ime(scenario)>0;i++)Thread.sleep(300);
            assertEquals(0,ime(scenario));
            androidx.test.espresso.Espresso.pressBack();
            ready(scenario,"location.pathname==='/' && window.__fuadNativeLayout===true");
            layout(scenario);screenshot("06-back-home");
            scenario.onActivity(a->a.setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE));
            ready(scenario,"innerWidth>500 && innerWidth>innerHeight");
            Thread.sleep(700);
            layout(scenario);screenshot("07-landscape");
            scenario.onActivity(a->a.setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
            ready(scenario,"innerHeight>innerWidth");
            // Exact local fallback asset is loaded without changing real marketplace data.
            scenario.onActivity(a->a.appWebView().loadUrl("https://localhost/offline.html"));
            ready(scenario,"document.body.innerText.includes('Check your internet connection')");
            assertEquals("Retry points at the current site","\"https://fuad-farm-marketplace.adilabdu52.chatgpt.site/\"",js(scenario,"document.querySelector('a').href"));
            screenshot("08-offline-retry");
        }
    }
}
