import bundle from "./chartBundle.json";
import { Bar } from "./core";
export const chartPage =
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>*{box-sizing:border-box}body{margin:0;background:#fff;font:11px system-ui;color:#52706a}#chart{position:absolute;inset:33px 0 0}#hud{padding:3px 4px;line-height:14px}</style></head><body><div id="hud"></div><div id="chart"></div><script>' +
  bundle.code +
  "</script><script>" +
  `
const lib=LightweightCharts,el=document.getElementById('chart'),chart=lib.createChart(el,{autoSize:true,layout:{textColor:'#647782',fontSize:10,attributionLogo:true},grid:{vertLines:{visible:false},horzLines:{color:'#edf1f3'}},timeScale:{timeVisible:true,secondsVisible:false,rightOffset:3},rightPriceScale:{scaleMargins:{top:.09,bottom:.27},borderVisible:false},crosshair:{mode:0}})
const green='#02966d',red='#e44d65',c=chart.addSeries(lib.CandlestickSeries,{upColor:green,downColor:red,wickUpColor:green,wickDownColor:red,borderVisible:false})
const v=chart.addSeries(lib.HistogramSeries,{priceScaleId:'vol',priceFormat:{type:'volume'},lastValueVisible:false,priceLineVisible:false})
v.priceScale().applyOptions({scaleMargins:{top:.81,bottom:0}})
const lines=[7,25,99].map((n,i)=>chart.addSeries(lib.LineSeries,{color:['#e5a337','#7864d9','#3281bb'][i],lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false}))
let first=true,last,selected=false
function hud(k){if(!k)return;document.getElementById('hud').innerText='开 '+k.open+'   高 '+k.high+'   低 '+k.low+'   收 '+k.close+'\\n'+new Date(k.time*1000).toISOString().slice(5,16).replace('T',' ')+' UTC'}
chart.subscribeCrosshairMove(p=>{selected=!!p.time;hud(p.seriesData.get(c)||last)})
window.draw=(bars)=>{
 if(!bars.length)return
 const values=bars.map(b=>({time:b.t/1000,open:b.o,high:b.h,low:b.l,close:b.c}))
 last=values[values.length-1]
 if(!selected)hud(last)
 if(first){const precision=last.close>100?2:last.close>1?4:last.close>.001?6:10;c.applyOptions({priceFormat:{type:'price',precision,minMove:10**(-precision)}})}
 c.setData(values)
 v.setData(bars.map(b=>({time:b.t/1000,value:b.q,color:b.c>=b.o?'#8ad4bc':'#f6abb4'})))
 ;[7,25,99].forEach((n,i)=>{let sum=0;const a=[];bars.forEach((b,j)=>{sum+=b.c-(j>=n?bars[j-n].c:0);if(j>=n-1)a.push({time:b.t/1000,value:sum/n})});lines[i].setData(a)})
 if(first){chart.timeScale().setVisibleLogicalRange({from:Math.max(0,bars.length-55),to:bars.length+3});first=false}
}
addEventListener('message',e=>{if(Array.isArray(e.data))window.draw(e.data)})
` +
  "</script></body></html>";
