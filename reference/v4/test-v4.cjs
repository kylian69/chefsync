const fs=require('fs'),assert=require('assert'),els={},document={getElementById:id=>els[id]??={set value(v){this.val=String(v)},get value(){return this.val},setAttribute(){},focus(){},showModal(){this.open=true},close(){this.open=false}}},localStorage={setItem(){}},setInterval=()=>{},confirm=()=>true;
eval(fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8').split('<script>')[1].split('</script>')[0]+ `
function create(n,z,b,c){newOrder();$('num').value=n;draft.zone=z;draft.bis=b;$('covers').value=c;next()}
reset(false);create('1',0,false,'2');add(0);commit(false)
create('1',0,true,'3');add(0);add(9);draft.vip=true;$('note').value='<test> & sauce';backToTable();next();commit(false)
assert.deepEqual(state.orders.map(o=>o.id),['1 int','1 bis int']);assert($('content').innerHTML.includes('&lt;test&gt; &amp; sauce'));assert($('content').innerHTML.includes('VIP'));assert.equal($('content').innerHTML.match(/<h2>/g).length,2)
create('01',0,true,'2');assert($('msg').textContent.includes('déjà'))
act(1,0);assert(!state.orders[1].call);act(1,1);let t=state.orders[1].start;assert(!state.orders[1].call);edit(1);next();add(2);commit(false);assert.equal(state.orders[1].start,t);act(1,2);assert(state.orders[1].vip);act(1,3);assert.equal(state.orders.length,1);undo();assert.equal(state.orders.length,2)
create('2',1,true,'1');add(0);commit(true);assert(state.orders[2].alert&&state.orders[2].call);assert.equal(state.orders[2].id,'V2 bis');act(2,1);state.orders[2].start-=901000;tick();assert($('time2').textContent.includes('Vérifier'))
create('4',2,true,'5');add(3);commit(false);assert.equal(state.orders[3].id,'T4 bis');edit(3);removeOrder();assert.equal(state.orders.length,3);assert.deepEqual(needs([4,3,5,6,2,3,2,1,1,2,1]),[11,10,4,15,3,3,2,2,13]);reset(false)
for(let i=0;i<8;i++)$('s'+i).value=[10,4,0,4,2,2,0,0][i]
$('whole').value=3;$('extra').value=1;assert.equal(lemonTotal(),13);updateStock()
create('8',1,false,'6');add(3);add(2);add(6);add(1);assert.match($('tot').textContent,/4 . 6/);$('note').value='Sauce spéciale';commit(true)
assert.equal(state.orders[0].covers,6);assert.equal(sum(state.orders[0].q),4)
act(0,3);assert.deepEqual(state.stock,[9,2,0,2,1,1,0,0,10]);assert.equal(state.sent.length,1);assert.match($('last').innerHTML,/Sauce spéciale/)
create('1',0,false,'9');for(let i=0;i<9;i++)add(3);assert.match($('tot').textContent,/✓/);commit(true);act(0,3);assert.equal(state.sent.length,2);assert.equal(state.sent[0].id,'1 int');showHistory();filterSent('speciale');assert.match($('results').innerHTML,/V8/);assert(!$('results').innerHTML.includes('1 int'));undo();assert.equal(state.sent.length,1);assert.equal(state.stock[8],10);assert.match($('last').innerHTML,/V8/)
state.stock[0]=10;render();assert.match($('bottom').innerHTML,/>[+]1</);state.stock[0]=7;render();assert.match($('bottom').innerHTML,/>−2</);assert.equal(signed(0),'0');reset(false);state.stock=Array(9).fill(10)
create('3',1,false,'4');for(let i=0;i<4;i++)add(3);custom(0);choose(0);adjustSide(1,1);applyCustom()
assert.deepEqual(cost(draft),[3,1,0,0,0,0,0,0,4]);assert.equal(portions(draft)[0].n,3);assert.equal(portions(draft)[1].n,1)
commit(false);custom(0,0);changeMany(1);adjustSide(8,-1);applyCustom();assert.equal(cost(state.orders[0])[8],2)
custom(-1,0);adjustSide(5,1);adjustSide(5,1);applyCustom()
assert.deepEqual(cost(state.orders[0]),[3,1,0,0,0,2,0,0,2]);assert.equal(sum(state.orders[0].q),4)
custom(2,0);clearSides();applyCustom();assert.equal(cost(state.orders[0])[8],3);undo();assert.equal(cost(state.orders[0])[8],2)
act(0,2);act(0,3);assert.deepEqual(state.stock,[7,9,10,10,10,8,10,10,8]);assert.match($('last').innerHTML,/Sans ¼ citron/);assert.match($('last').innerHTML,/Gratin → Riz blanc/);showHistory();filterSent('gribiche');assert.match($('results').innerHTML,/V3/)
undo();assert.deepEqual(state.stock,Array(9).fill(10));assert.equal(state.sent.length,0)
edit(0);next();minus=true;add(3);assert.equal(draft.q[3],3);assert.equal(cost(draft)[0],2);commit(true)
custom(0,0);clearSides();applyCustom();assert.equal(cost(state.orders[0])[1],0)
console.log('OK custom')`)







