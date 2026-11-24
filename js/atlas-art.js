(() => {
const el = id=>document.getElementById(id);
const canvas = el('portal');
function drawPortal(){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(!w || !h) return;
  const ratio=Math.min(devicePixelRatio,2);
  canvas.width=w*ratio;canvas.height=h*ratio;
  const c=canvas.getContext('2d');
  c.scale(ratio,ratio);
  const unit=Math.min(w/660,h/490);
  c.translate(w*.51,h*.54);c.scale(unit,unit);
  const step=Number(el('stage').value);
  const project=([x,y],z)=>[x+z*.88,y-z*.45+x*.15];
  function shape(points,fill){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();
  }
  // Each sheet has a pitched outer edge and a cut-through arch.
  const profile=[[-125,148],[-125,-45],[-45,-154],[119,-96],[119,148],[73,148],[73,16]];
  for(let i=0;i<=30;i++){
    const t=Math.PI*i/30;
    profile.push([74*Math.cos(t),16-92*Math.sin(t)]);
  }
  profile.push([-74,148]);
  for(let i=43;i>=0;i--){
    const z=(i-21.5)*5.1;
    const wave=Math.sin(i/43*Math.PI)*31;
    const points=profile.map(([x,y])=>[x+(y<0?wave:0),y-(y<0?wave*.5:0)]);
    const shifted=z+(i>=8*(step+1)?19:0);
    const face=points.map(p=>project(p,shifted));
    const rear=points.map(p=>project(p,shifted+2.8));
    shape(rear,'#182a20');
    for(let j=0;j<face.length;j++){
      const k=(j+1)%face.length;
      shape([face[j],rear[j],rear[k],face[k]],'#203b28');
    }
    shape(face,i%9===step?'#deeeb6':'#93ac68');
    c.strokeStyle='#183425';c.lineWidth=.9;c.stroke();
  }
}
const labels = ['Tertarik', 'Mendaftar', 'Mengikuti tes', 'Daftar ulang', 'Menjadi mahasiswa'];
function updateStage() {
  const index = Number(el('stage').value);
  el('stageName').textContent = labels[index];
  el('plateCode').textContent = String(index + 1).padStart(2, '0') + ' / 05';
  el('heroValue').textContent = 'Tahap ' + (index + 1) + ' dari 5';
  el('stage').setAttribute('aria-valuetext', labels[index]);
  drawPortal();
}
const exampleCounts = { Website: [80, 56, 40, 28, 24], Instagram: [100, 60, 36, 24, 18] };
const sampleChannel = el('sampleChannel');
function updateSample() {
  const counts = exampleCounts[sampleChannel.value];
  el('sampleStages').replaceChildren(...labels.map((label, index) => {
    const row = document.createElement('li');
    const value = document.createElement('strong');
    value.textContent = counts[index];
    row.append(label, value);
    row.style.setProperty('--share', counts[index] / counts[0]);
    return row;
  }));
}
sampleChannel.addEventListener('change', updateSample);
updateSample();
el('stage').addEventListener('input', updateStage);
new ResizeObserver(drawPortal).observe(canvas);
updateStage();
})();
