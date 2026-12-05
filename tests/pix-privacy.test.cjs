const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/../SoftwareSuites/pix-pro.html','utf8');
function setup(){
  const els={}; const requests=[]; let images=[];
  function el(id){ return els[id] ||= {value:'',textContent:id==='payload'?'—':'',innerHTML:'',style:{},events:{},addEventListener(type,fn){this.events[type]=fn},appendChild(img){this.child=img},firstElementChild:{textContent:''}}; }
  class FakeImage {constructor(){this.style={};images.push(this)} set src(v){requests.push(v)} }
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(script,{document:{querySelector:s=>el(s.slice(1))},Image:FakeImage,TextEncoder,Number,String,RangeError,Error,encodeURIComponent,navigator:{clipboard:{writeText:async()=>{}}}});
  return {el,requests,images};
}
test('sem envio ao carregar ou editar, nem ao gerar payload',()=>{let x=setup(); x.el('key').value='chave-teste';x.el('name').value='Teste';x.el('city').value='Lages';x.el('key').events.input();x.el('gen').onclick();assert.equal(x.requests.length,0);assert.match(x.el('payload').textContent,/chave-teste/)});
test('QR externo apenas ao clicar e dados alterados invalidam',()=>{let x=setup();x.el('key').value='chave-teste';x.el('name').value='Teste';x.el('city').value='Lages';x.el('gen').onclick();x.el('qr').onclick();assert.equal(x.requests.length,1);assert.match(x.requests[0],/chave-teste/);x.el('key').events.input();assert.equal(x.el('payload').textContent,'—');x.images[0].onload();assert.equal(x.el('qrbox').child,undefined);x.el('qr').onclick();assert.equal(x.requests.length,1)});
test('falha de validação remove payload anterior',()=>{let x=setup();x.el('key').value='abc';x.el('name').value='Teste';x.el('city').value='Lages';x.el('gen').onclick();x.el('key').value='';x.el('gen').onclick();assert.equal(x.el('payload').textContent,'—');x.el('qr').onclick();assert.equal(x.requests.length,0)});
