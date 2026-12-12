import './i18n.mjs?v=chart-currency-v1';
import {portfolioStore as store,accountReady} from './cloud-store.mjs';
import {syncLabel} from './account.mjs?v=chart-currency-v1';
import {project} from './projection.mjs';
import {chartScale,viewportTicks} from './chart-scale.mjs?v=hundred-ticks';
import {panTimeRange,panValueRange} from './chart-pan.mjs';
import {DAY,zoomChartView} from './chart-zoom.mjs?v=restore-full-view';
import {currentMarketDate} from './dates.mjs';
import {enhanceDateInput} from './pixel-date.mjs?v=1';
const $=s=>document.querySelector(s),today=currentMarketDate();
const money=n=>'¥ '+new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(n);
const contributionFormat=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const axisFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0});
const defaults={start:today,years:5,initial:0,amount:1000,frequency:'monthly',rate:6,rateUnit:'yearly'};
const metric='assets';
let plan={...defaults},records=[],result,viewport=null,valueViewport=null,dragState=null,chartGeometry,zoomFrame;
$('#p-chart-range').addEventListener('change',()=>{viewport=null;valueViewport=null;draw();});
$('#p-chart-reset').addEventListener('click',()=>{viewport=null;valueViewport=null;draw();});
const stored=store.read();if(stored){plan=stored.plan;records=stored.records;}
let displayed=JSON.stringify({plan,records});
function updateAccount(){
  const data=store.read()||{plan:{...defaults},records:[]};
  const serialized=JSON.stringify(data);
  if(serialized!==displayed){plan=data.plan;records=data.records;displayed=serialized;fillPlan();render();}
  $('#save-status').textContent=syncLabel();
  const blocked=!!store.user&&!store.envelope&&store.state!=='empty';
  for(const form of ['#projection-form','#actual-form'])for(const input of document.querySelectorAll(form+' input,'+form+' select,'+form+' button'))input.disabled=blocked;
  if(!blocked)$('#actual-form button').disabled=plan.start>(today<result.end?today:result.end);
}
store.addEventListener('change',updateAccount);
window.addEventListener('shiri:language',updateAccount);
accountReady.then(updateAccount);
function save(){
  try{
    const data={plan,records};
    if(store.user&&!store.envelope)store.create(data);else store.save(data);
    displayed=JSON.stringify(data);
    $('#save-status').textContent=store.user?syncLabel():'已保存到当前浏览器';
  }catch(error){$('#save-status').textContent='浏览器无法保存，刷新后更改会丢失';throw error;}
}
function fillPlan(){for(const [id,key] of Object.entries({'p-start':'start','p-years':'years','p-initial':'initial','p-amount':'amount','p-frequency':'frequency','p-rate':'rate','p-rate-unit':'rateUnit'}))$('#'+id).value=plan[key];}
fillPlan();$('#a-date').value=today;
for(const input of document.querySelectorAll('#p-start,#a-date'))enhanceDateInput(input);
$('#projection-form').addEventListener('submit',e=>{e.preventDefault();try{const candidate={start:$('#p-start').value,years:Number($('#p-years').value),initial:Number($('#p-initial').value),amount:Number($('#p-amount').value),frequency:$('#p-frequency').value,rate:Number($('#p-rate').value),rateUnit:$('#p-rate-unit').value};project(candidate,records,today);plan=candidate;save();render();$('#plan-error').textContent='';}catch(error){$('#plan-error').textContent=error.message;}});
const recordDate=$('#a-date'),recordError=$('#record-error');
recordDate.addEventListener('invalid',event=>{
  if(!recordDate.validity.rangeUnderflow)return;
  event.preventDefault();
  recordDate.setAttribute('aria-invalid','true');
  recordError.textContent='日期要大于计划开始日期。';
  recordDate.focus();
});
recordDate.addEventListener('input',()=>{
  if(recordDate.getAttribute('aria-invalid')!=='true')return;
  recordDate.removeAttribute('aria-invalid');
  recordError.textContent='';
});
$('#actual-form').addEventListener('submit',e=>{e.preventDefault();try{const value=$('#a-value').value;if(!value.trim())throw Error('请填写实际数据。');const record={date:$('#a-date').value,mode:'assets',value:Number(value)};const candidate=[...records.filter(r=>r.date!==record.date),record].sort((a,b)=>a.date.localeCompare(b.date));project(plan,candidate,today);records=candidate;save();render();$('#record-error').textContent='';$('#a-value').value='';}catch(error){$('#record-error').textContent=error.message;}});
function displayGap(element,value){
  const rounded=Math.round(value*100)/100;
  element.textContent=(rounded>0?'+':rounded<0?'−':'')+money(Math.abs(rounded));
  element.classList.toggle('gap-positive',rounded>0);
  element.classList.toggle('gap-negative',rounded<0);
}
function render(){
  viewport=null;valueViewport=null;
  result=project(plan,records,today);const final=result.expected.at(-1),latest=result.latest;
  $('#projection-range').textContent=plan.start+' — '+result.end;
  $('#forecast-assets').textContent=money(final.assets);$('#forecast-profit').textContent=money(final.profit);$('#forecast-invested').textContent='¥ '+contributionFormat.format(final.invested);
  $('#progress-date').textContent=latest?'最新纪录至 '+latest.date:'尚无实际记录';
  const target=latest?result.expected.find(p=>p.date===latest.date):null;
  $('#actual-assets').textContent=latest?money(latest.assets):'—';$('#current-target').textContent=target?money(target.assets):'—';
  if(latest)displayGap($('#target-gap'),latest.assets-target.assets);else{$('#target-gap').textContent='—';$('#target-gap').classList.remove('gap-positive','gap-negative');}
  const elapsed=Math.max(0,Math.min(100,(Date.parse(latest?.date||today)-Date.parse(plan.start))/(Date.parse(result.end)-Date.parse(plan.start))*100));
  $('#progress-fill').style.width=elapsed+'%';
  const min=plan.start,max=today<result.end?today:result.end;
  $('#a-date').min=min;$('#a-date').max=max;$('#actual-form button').disabled=min>max;
  $('#p-chart-range option[value=recorded]').disabled=!latest;
  if(!latest)$('#p-chart-range').value='full';
  $('#records-empty').hidden=records.length>0;
  const body=$('#records-body');body.replaceChildren();
  for(const record of [...records].reverse()){
    const row=result.actual.find(p=>p.date===record.date),target=result.expected.find(p=>p.date===record.date),tr=document.createElement('tr');
    const values=[record.date,money(row.assets),money(row.profit)];
    for(const value of values){const td=document.createElement('td');td.textContent=value;tr.append(td);}
    const gap=document.createElement('td');displayGap(gap,row.assets-target.assets);tr.append(gap);
    const td=document.createElement('td'),button=document.createElement('button');button.type='button';button.className='record-delete';button.textContent='删除';button.setAttribute('aria-label','删除 '+record.date+' 的记录');button.addEventListener('click',()=>{records=records.filter(r=>r.date!==record.date);save();render();$('#record-error').textContent='已删除记录。';});td.append(button);tr.append(td);body.append(tr);
  }
  draw();
}
function draw(){
  if(!result)return;
  const svg=$('#projection-chart'),W=Math.max(300,svg.clientWidth||800),H=320,R=22,T=25,B=38,ph=H-T-B;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const chartEnd=$('#p-chart-range').value==='recorded'&&result.latest?result.latest.date:result.end;
  const bounds={start:Date.parse(plan.start),end:Date.parse(chartEnd)};
  viewport??={...bounds};
  const {start,end}=viewport,span=end-start;
  $('#p-chart-reset').hidden=Math.abs(start-bounds.start)<1&&Math.abs(end-bounds.end)<1&&!valueViewport;
  const pixel=v=>Math.round(v/2)*2;
  const first=Math.max(0,Math.floor((start-bounds.start)/DAY)),last=Math.min(result.expected.length-1,Math.ceil((end-bounds.start)/DAY));
  const visible=result.expected.slice(first,last+1);
  const indices=new Set([0,visible.length-1]);const stride=Math.max(1,Math.floor(visible.length/250));for(let i=0;i<visible.length;i+=stride)indices.add(i);
  const expected=[...indices].sort((a,b)=>a-b).map(i=>visible[i]);
  const actual=result.actual.filter((p,i,rows)=>Date.parse(p.date)>=start&&Date.parse(p.date)<=end||i+1<rows.length&&Date.parse(p.date)<start&&Date.parse(rows[i+1].date)>=start||i>0&&Date.parse(p.date)>end&&Date.parse(rows[i-1].date)<=end);
  // Scale to the visible line, interpolating segments that cross a boundary.
  const values=[];
  for(const rows of [expected,actual]){
    for(let i=0;i<rows.length;i++){
      const p=rows[i],t=Date.parse(p.date);
      if(t>=start&&t<=end)values.push(p[metric]);
      if(i){const previous=rows[i-1],pt=Date.parse(previous.date);for(const edge of [start,end])if(pt<edge&&t>edge)values.push(previous[metric]+(p[metric]-previous[metric])*(edge-pt)/(t-pt));}
    }
  }
  const automatic=chartScale(values,100);
  const {lo,hi}=valueViewport??automatic;
  const ticks=valueViewport?viewportTicks(valueViewport,100):automatic.ticks;
  const labels=ticks.map(value=>axisFormat.format(value));
  const L=Math.max(64,...labels.map(label=>label.length*8+14)),pw=W-L-R;
  chartGeometry={W,L,pw,bounds,T,ph,values:{lo,hi}};
  const x=d=>pixel(L+(span?(Date.parse(d)-start)/span*pw:pw/2));
  const y=v=>pixel(T+(hi-v)/(hi-lo)*ph);
  const path=rows=>rows.map((p,i)=>`${i?'L':'M'}${x(p.date)},${y(p[metric])}`).join(' ');
  let html=`<defs><clipPath id="projection-clip"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs>`;
  for(const [index,v] of ticks.entries())html+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" class="${v===0?'projection-zero':'projection-grid'}" stroke-dasharray="2 6"/><text x="${L-10}" y="${y(v)+4}" text-anchor="end" font-size="12">${labels[index]}</text>`;
  for(let i=0;i<(span?4:1);i++){const t=Math.round((start+span*i/3)/DAY)*DAY;const d=new Date(t).toISOString().slice(0,10);html+=`<text x="${span?L+pw*i/3:L+pw/2}" y="${H-10}" text-anchor="middle" font-size="12">${span<=120*86400000?d.slice(5):d.slice(0,7)}</text>`;}
  html+=`<g clip-path="url(#projection-clip)"><path d="${path(expected)} L${x(expected.at(-1).date)},${y(0)} L${x(expected[0].date)},${y(0)} Z" class="projection-area" fill-opacity=".25"/><path d="${path(expected)}" fill="none" class="projection-forecast-line" stroke-width="2" stroke-dasharray="6 4" stroke-linecap="square" stroke-linejoin="miter"/>`;
  if(expected.length===1)html+=`<rect x="${x(plan.start)-4}" y="${y(expected[0][metric])-4}" width="8" height="8" class="projection-forecast-point"/>`;
  if(actual.length){html+=`<path d="${path(actual)}" fill="none" class="projection-actual-line" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/>`;for(const p of actual)html+=`<rect x="${x(p.date)-4}" y="${y(p[metric])-4}" width="8" height="8" class="projection-actual-point" stroke-width="2"/>`;}
  html+=`</g><line id="p-crosshair" y1="${T}" y2="${H-B}" stroke-dasharray="2 6" visibility="hidden"/><rect id="projection-hit" x="${L}" y="${T}" width="${pw}" height="${ph}" fill="transparent" tabindex="0" role="slider" aria-label="浏览预期日期，使用左右方向键" aria-valuemin="0" aria-valuemax="${visible.length-1}" aria-valuenow="0"/>`;
  svg.innerHTML=html;const tip=$('#projection-tooltip'),hit=$('#projection-hit');tip.hidden=true;let index=0;
  const show=i=>{index=Math.max(0,Math.min(visible.length-1,i));const p=visible[index],actual=result.actual.find(r=>r.date===p.date);tip.replaceChildren();const title=document.createElement('strong');title.textContent=p.date;tip.append(title);for(const [name,value] of [['理想预期',money(p[metric])],['实际记录',actual?money(actual[metric]):'尚无记录'],['累计投入',money(p.invested)]]){const row=document.createElement('div');row.className='tooltip-line';const a=document.createElement('span'),b=document.createElement('span');a.textContent=name;b.textContent=value;row.append(a,b);tip.append(row);}tip.hidden=false;tip.style.top='8px';tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,x(p.date)+12))+'px';const cross=$('#p-crosshair');cross.setAttribute('x1',x(p.date));cross.setAttribute('x2',x(p.date));cross.setAttribute('visibility','visible');hit.setAttribute('aria-valuenow',index);hit.setAttribute('aria-valuetext',p.date+'，理想预期 '+money(p[metric]));};
  const hide=()=>{tip.hidden=true;$('#p-crosshair').setAttribute('visibility','hidden');};
  hit.addEventListener('pointermove',e=>{if(dragState)return;const r=svg.getBoundingClientRect(),fraction=((e.clientX-r.left)/r.width*W-L)/pw;const desired=Math.round((start+fraction*span-Date.parse(visible[0].date))/DAY);let nearest=desired;for(const p of actual){const i=Math.round((Date.parse(p.date)-Date.parse(visible[0].date))/DAY);if(Math.abs(x(p.date)-(L+fraction*pw))<9){nearest=i;break;}}show(nearest);});hit.addEventListener('pointerleave',hide);hit.addEventListener('focus',()=>show(index));hit.addEventListener('blur',hide);hit.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));}});
}
// Listen on the stable SVG so successive trackpad events survive redraws.
$('#projection-chart').addEventListener('wheel',e=>{
  if(!chartGeometry||dragState)return;
  const {W,L,pw,bounds,T,ph}=chartGeometry,r=e.currentTarget.getBoundingClientRect();
  const px=(e.clientX-r.left)/r.width*W,py=(e.clientY-r.top)/r.height*320;
  if(px<L||px>L+pw||py<T||py>T+ph)return;
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?320:1);
  if(!delta)return;
  e.preventDefault();
  const zoom=Math.max(-200,Math.min(200,delta))*(e.ctrlKey?.01:.002);
  const next=zoomChartView(viewport,valueViewport,bounds,(px-L)/pw,zoom);
  viewport=next.time;
  valueViewport=next.values;
  scheduleDraw();
},{passive:false});
// Capture on the stable SVG: the hit rectangle is replaced during each redraw.
const chart=$('#projection-chart');
const scheduleDraw=()=>{if(!zoomFrame)zoomFrame=requestAnimationFrame(()=>{zoomFrame=null;draw();});};
chart.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||!chartGeometry)return;
  const r=chart.getBoundingClientRect(),g=chartGeometry;
  const x=(e.clientX-r.left)/r.width*g.W,y=(e.clientY-r.top)/r.height*320;
  if(x<g.L||x>g.L+g.pw||y<g.T||y>g.T+g.ph)return;
  dragState={id:e.pointerId,x:e.clientX,y:e.clientY,view:{...viewport},values:{...g.values},valueView:valueViewport,
    width:g.pw/g.W*r.width,height:g.ph/320*r.height,bounds:g.bounds};
  chart.setPointerCapture(e.pointerId);chart.classList.add('dragging');
  $('#projection-tooltip').hidden=true;$('#p-crosshair').setAttribute('visibility','hidden');
  e.preventDefault();
});
chart.addEventListener('pointermove',e=>{
  if(!dragState||e.pointerId!==dragState.id)return;
  const d=dragState;
  viewport=panTimeRange(d.view,d.bounds,(e.clientX-d.x)/d.width);
  valueViewport=e.clientY===d.y?d.valueView:panValueRange(d.values,(e.clientY-d.y)/d.height);
  scheduleDraw();
});
function finishDrag(e){
  if(!dragState||e.pointerId!==dragState.id)return;
  dragState=null;chart.classList.remove('dragging');
  if(chart.hasPointerCapture(e.pointerId))chart.releasePointerCapture(e.pointerId);
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])chart.addEventListener(event,finishDrag);
let resize;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(draw,100);});render();
