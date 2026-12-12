// Round the domain to multiples of a readable step so zero is always a tick.
export function chartScale(values,minStep=0){
  const finite=values.filter(Number.isFinite);
  let lo=Math.min(0,...finite),hi=Math.max(0,...finite);
  if(lo===hi){lo=-1;hi=1;}
  const padding=(hi-lo)*.12;
  hi+=padding;
  if(lo<0)lo-=padding;
  const step=readableStep(hi-lo,minStep);
  const first=Math.floor(lo/step),last=Math.ceil(hi/step);
  const ticks=axisTicks(first,last,step);
  return {lo:ticks[0],hi:ticks.at(-1),ticks};
}

export function viewportTicks({lo,hi},minStep){
  const step=readableStep(hi-lo,minStep);
  return axisTicks(Math.ceil(lo/step),Math.floor(hi/step),step);
}

function readableStep(span,minStep){
  const raw=span/4;
  const magnitude=10**Math.floor(Math.log10(raw));
  const step=[1,2,2.5,5,10].find(n=>n>=raw/magnitude)*magnitude;
  return minStep?Math.ceil(step/minStep)*minStep:step;
}

function axisTicks(first,last,step){
  return Array.from({length:last-first+1},(_,i)=>Number(((first+i)*step).toPrecision(12)));
}
