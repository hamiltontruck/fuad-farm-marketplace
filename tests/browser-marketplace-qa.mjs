import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { chromium } = await import(pathToFileURL(process.env.FUAD_PLAYWRIGHT_PATH).href);
const origin = "http://127.0.0.1:4173";
const ids = {buyer:"00000000-0000-4000-8000-000000000001",seller:"00000000-0000-4000-8000-000000000002",broker:"00000000-0000-4000-8000-000000000003",admin:"00000000-0000-4000-8000-000000000004"};
const listing = {id:"00000000-0000-4000-8000-000000000010",owner_id:ids.seller,title:"QA teff listing",category:"farm",category_label:"Farm",transaction:"sell",price:120,price_suffix:"kg",location:"Adama",seller_name:"QA Seller",phone:"+251900000000",role_label:"Seller",condition:"New",description:"Synthetic listing; no live data",image_urls:["/api/uploads?key=qa-cover","/api/uploads?key=qa-alternate"],status:"active",verified:false,created_at:"2026-12-05T10:00:00Z"};
const brokerListing = {...listing,id:"00000000-0000-4000-8000-000000000011",owner_id:ids.broker,title:"QA broker listing",transaction:"broker",role_label:"Broker"};
const orders=[];
const browser=await chromium.launch({headless:true});
const contexts=[];
const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET, POST, OPTIONS, PATCH, DELETE","content-type":"application/json"};
async function session(role,width=390){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  contexts.push(context);
  await context.addInitScript(({role,id})=>{
    if(!sessionStorage.getItem("qa-initialized")){
      localStorage.setItem("fuad-marketplace-language-v1","en");
      if(role) localStorage.setItem("fuad-supabase-session-v1",JSON.stringify({access_token:role,refresh_token:role,expires_at:Math.floor(Date.now()/1000)+3600,user:{id,email:role+"@example.test"}}));
      sessionStorage.setItem("qa-initialized","yes");
    }
    sessionStorage.setItem("fuad-marketplace-supabase-sync-reloaded-v1","done");
  },{role,id:ids[role]});
  await context.route("**/*",async route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin===origin){
      if(url.pathname==="/api/uploads") return route.fulfill({status:200,contentType:"image/svg+xml",body:"<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"2\" height=\"2\"><rect width=\"2\" height=\"2\" fill=\"green\"/></svg>"});
      return route.continue();
    }
    if(!url.hostname.endsWith(".supabase.co")) return route.abort();
    if(req.method()==="OPTIONS") return route.fulfill({status:204,headers});
    const token=(req.headers().authorization||"").replace(/^Bearer /,"");
    const id=ids[token];
    let response=[],status=200;
    if(url.pathname==="/rest/v1/listings"){
      const owner=url.searchParams.get("owner_id");
      response=owner?[listing,brokerListing].filter(x=>"eq."+x.owner_id===owner):[listing,brokerListing];
    }else if(url.pathname==="/rest/v1/profiles"){
      response=id?[{id,full_name:"QA "+token,business_name:"QA "+token,role:token,is_admin:token==="admin",phone:"",region:"",specialty:"",experience:"",avatar_url:null}]:[];
    }else if(url.pathname==="/rest/v1/rpc/request_marketplace_order"){
      const body=req.postDataJSON();
      assert.equal(token,"buyer");assert.equal(body.p_listing_id,listing.id);assert.equal(body.p_quantity,3);assert.equal(body.p_delivery_location,"Adama QA");
      if(!orders.some(x=>x.id===body.p_id)) orders.push({id:body.p_id,listing_title:listing.title,buyer_id:ids.buyer,seller_id:ids.seller,quantity:body.p_quantity,delivery_location:body.p_delivery_location,created_at:listing.created_at});
      status=204;
    }else if(url.pathname==="/rest/v1/order_requests"){
      response=orders.filter(x=>x.buyer_id===id||x.seller_id===id);
    }else if(url.pathname==="/rest/v1/rpc/admin_moderate_listing"){
      assert.equal(token,"admin");const body=req.postDataJSON();assert.equal(body.p_status,"hidden");assert.equal(body.p_reason,"QA moderation");status=204;
    }
    return route.fulfill({status,headers,...(status===204?{}:{body:JSON.stringify(response)})});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  return page;
}
async function open(page,path){await page.goto(origin+path,{waitUntil:"domcontentloaded"});await page.locator(".fuad-bottom-nav").waitFor();await page.waitForFunction(()=>document.documentElement.lang==="en");}
async function noOverflow(page,label){const dims=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(dims.scroll<=dims.width+1,label+" overflow "+JSON.stringify(dims));}
try{
  const buyer=await session("buyer");
  for(const width of [320,360,390,412,430]){
    await buyer.setViewportSize({width,height:844});
    await open(buyer,"/live-listings");
    await buyer.getByRole("heading",{name:listing.title}).waitFor();
    await noOverflow(buyer,"live-listings "+width);
    await open(buyer,"/orders");
    await buyer.getByText("No order requests yet.").waitFor();
    await noOverflow(buyer,"orders "+width);
    console.log("PASS responsive live listings and orders",width);
  }
  await open(buyer,"/");
  const homeCard=buyer.locator(".listing-card").filter({hasText:listing.title});
  const homeCover=homeCard.locator("img.listing-cover-photo");
  await homeCover.waitFor({state:"visible"});
  assert.equal(await homeCover.getAttribute("src"),listing.image_urls[0]);
  await open(buyer,"/live-listings");
  const liveCard=buyer.locator(".ops-listing").filter({hasText:listing.title});
  const liveCover=liveCard.locator("img.ops-listing-image");
  await liveCover.waitFor({state:"visible"});
  assert.equal(await liveCover.getAttribute("src"),listing.image_urls[0]);
  console.log("PASS selected cover photo on Home and Live Listings (mocked backend)");
  await open(buyer,"/live-listings");
  const card=buyer.locator(".ops-listing").filter({hasText:listing.title});
  await card.getByRole("button",{name:"Order",exact:true}).click();
  await buyer.getByLabel("Quantity").fill("3");
  await buyer.getByLabel("Delivery location").fill("Adama QA");
  await noOverflow(buyer,"order dialog");
  await buyer.getByRole("button",{name:"Send request"}).click();
  await buyer.getByText("Your order request was sent to the seller.").waitFor();
  await buyer.getByRole("dialog").getByRole("link",{name:"Orders"}).click();
  await buyer.locator(".fuad-order-card").filter({hasText:listing.title}).waitFor();
  await buyer.getByRole("button",{name:/^Sent/}).click();
  assert.equal(await buyer.locator(".fuad-order-card").count(),1);
  assert.equal(orders.length,1);
  console.log("PASS buyer sends one order and sees Sent");
  const seller=await session("seller");
  await open(seller,"/orders");
  await seller.locator(".fuad-order-card").filter({hasText:listing.title}).waitFor();
  await seller.getByRole("button",{name:/^Received/}).click();
  assert.equal(await seller.locator(".fuad-order-card").count(),1);
  console.log("PASS seller Received");
  const broker=await session("broker");
  await open(broker,"/orders");
  await broker.getByText("No order requests yet.").waitFor();
  await open(broker,"/broker-dashboard");
  await broker.getByRole("heading",{name:brokerListing.title}).waitFor();
  await noOverflow(broker,"broker dashboard");
  console.log("PASS broker UI and unrelated order isolation (mocked backend)");
  await open(seller,"/admin");
  await seller.getByRole("heading",{name:"This account is not an admin"}).waitFor();
  const admin=await session("admin");
  await open(admin,"/admin");
  const adminCard=admin.locator(".ops-admin-listing").filter({hasText:listing.title});
  await adminCard.getByLabel("Moderation reason").fill("QA moderation");
  await adminCard.getByRole("button",{name:"Hide",exact:true}).click();
  await adminCard.locator(".ops-pill[data-status=hidden]").filter({hasText:"hidden"}).waitFor({state:"visible"});
  await noOverflow(admin,"admin dashboard");
  console.log("PASS admin moderation and non-admin denial (mocked backend)");
  await open(buyer,"/orders");
  await buyer.locator(".fuad-more summary").click();
  await buyer.getByRole("button",{name:"OR",exact:true}).click();
  await buyer.getByRole("heading",{name:"Ajajoota",exact:true}).waitFor();
  await buyer.getByRole("button",{name:"አማ",exact:true}).click();
  await buyer.getByRole("heading",{name:"ትዕዛዞች",exact:true}).waitFor();
  await buyer.getByRole("button",{name:"EN",exact:true}).click();
  await buyer.getByRole("heading",{name:"Orders",exact:true}).waitFor();
  console.log("PASS OR/AM/EN live language switch");
}finally{await browser.close();}
