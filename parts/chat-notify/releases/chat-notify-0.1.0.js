/*! goh-parts chat-notify 0.1.0
MIT License

Copyright (c) 2026 Marcus Goh

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
var f={info:"\u2139\uFE0F",good:"\u2705",warn:"\u26A0\uFE0F",error:"\u{1F6D1}"},g=t=>String(t).replace(/[&<>"]/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[e]),p=t=>t==null||String(t).trim()===""?"-":g(t),y=t=>new Promise(e=>setTimeout(e,t));function b({event:t="",level:e="info",title:s="",facts:a={},link:r,thread:n,private:o=!1,secret:c}={}){let i=Object.entries(a??{}).map(([d,h])=>({decoratedText:{topLabel:String(d),text:p(h),wrapText:!0}}));o&&c!==void 0&&i.push({decoratedText:{topLabel:"Private",text:`<b>${p(c)}</b>`,wrapText:!0}});let l=i.length?i:[{textParagraph:{text:"-"}}];/^https:\/\//.test(r?.url??"")&&l.push({buttonList:{buttons:[{text:r.text||"Open",onClick:{openLink:{url:r.url}}}]}});let u={cardsV2:[{cardId:t||"notice",card:{header:{title:`${f[e]??f.info} ${s||"-"}`,subtitle:t},sections:[{widgets:l}]}}]};return n&&(u.thread={threadKey:String(n)}),u}async function w(t,e,{retryAfterMs:s=1e3}={}){if(!t)return console.log(`chat-notify: no webhook URL, skipped ${e?.event??""}`),!1;let a;try{a=new URL(t)}catch{return console.log("chat-notify: bad webhook URL, skipped"),!1}e?.thread&&a.searchParams.set("messageReplyOption","REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD");let r;try{r={method:"POST",headers:{"content-type":"application/json; charset=UTF-8"},body:JSON.stringify(b(e))}}catch{return console.log("chat-notify: message could not be built, skipped"),!1}for(let n=0;n<2;n++){try{let o=await fetch(a,r);if(o.ok)return!0;if(o.status!==429&&o.status<500)return console.log(`chat-notify: ${o.status}, not sent`),!1;console.log(`chat-notify: ${o.status}${n?", gave up":", retrying"}`)}catch(o){console.log(`chat-notify: ${o?.name??"error"}${n?", gave up":", retrying"}`)}n||await y(s)}return!1}export{b as card,w as notify};
