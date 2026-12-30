self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("message",event=>event.waitUntil((async()=>{
 const cache=await caches.open("void-worker-fixture");
 if(event.data.value!==undefined)await cache.put("/containers/worker-value",new Response(event.data.value));
 const response=await cache.match("/containers/worker-value");event.ports[0].postMessage(response?await response.text():null);
})()));
