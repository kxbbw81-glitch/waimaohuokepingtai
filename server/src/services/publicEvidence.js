import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";

function publicAddress(address) {
  if (isIP(address) !== 4) return false; // 保守拒绝IPv6和IPv4映射绕过。
  const [a,b] = address.split(".").map(Number);
  return !(a===0 || a===10 || a===127 || a>=224 || (a===169&&b===254) || (a===172&&b>=16&&b<=31) || (a===192&&b===168) || (a===100&&b>=64&&b<=127) || (a===198&&(b===18||b===19)) || (a===192&&b===0));
}
export async function resolvePublicHost(host) {
  let timer;
  try {
    const addresses = await Promise.race([lookup(host, { all:true, family:4 }), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("DNS解析超时")), 5000); })]);
    if (!addresses.length || addresses.some(a => !publicAddress(a.address))) throw new Error("仅支持公网服务器");
    return addresses;
  } finally { clearTimeout(timer); }
}
export async function publicEvidence(url, redirects = 0) {
  const target = new URL(url);
  if (!["https:","http:"].includes(target.protocol) || target.username || target.password || (target.port && !["80","443"].includes(target.port))) throw new Error("证据链接不是公开网页");
  if (/(^|\.)(localhost|example\.(com|net|org))$|\.(test|invalid|local)$/i.test(target.hostname)) throw new Error("不接受示例网址或本地地址");
  const addresses = await resolvePublicHost(target.hostname);
  if (!addresses.length || addresses.some(a=>!publicAddress(a.address))) throw new Error("证据地址不是公网地址");
  // 固定已校验DNS结果，防止重绑定及访问云元数据服务。
  const result = await new Promise((resolve,reject)=>{
    const transport=target.protocol==="https:"?https:http;
    const request=transport.get(target,{headers:{"User-Agent":"TradeEvidenceVerifier/1.0","Accept":"text/html,text/plain"},lookup:(host,opts,cb)=>cb(null,opts.all?[{address:addresses[0].address,family:4}]:addresses[0].address,4)},response=>{
      const chunks=[];let size=0;
      response.on("data",chunk=>{size+=chunk.length;if(size>512000){request.destroy(new Error("证据网页过大"));return;}chunks.push(chunk);});
      response.on("end",()=>resolve({status:response.statusCode,location:response.headers.location,text:Buffer.concat(chunks).toString("utf8")}));
      response.on("error",reject);
    });
    request.setTimeout(10000,()=>request.destroy(new Error("证据网页读取超时")));
    const deadline = setTimeout(() => request.destroy(new Error("证据网页读取超时")), 15000);
    request.once("close", () => clearTimeout(deadline));
    request.on("error",reject);
  });
  if (result.status>=300&&result.status<400&&result.location&&redirects<3) return publicEvidence(new URL(result.location,target).href,redirects+1);
  if (result.status!==200) throw new Error("证据网页无法读取");
  return result.text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
}
