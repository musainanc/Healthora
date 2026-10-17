// Dependency-free interaction smoke checks; this is not a browser/layout test.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const elements=new Map();
for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
 assert(!elements.has(id),`duplicate ID ${id}`);
 elements.set(id,{value:'',textContent:'',innerHTML:'',hidden:false,dataset:{},append(){},reset(){},setAttribute(){},removeAttribute(){}});
}
const el=id=>{assert(elements.has(id),`missing ${id}`);return elements.get(id);};
for(const id of ['save-plan','reject-plan','plan-status'])elements.set(id,{textContent:'',disabled:false});
const context={console,Date,Math,Number,String,Array,location:{hash:'#overview'},window:{addEventListener(){},scrollTo(){}},document:{getElementById:el,querySelectorAll(){return [];},addEventListener(){},createElement(){return {textContent:'',className:''};}}};
vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'mockup.js'),'utf8'),context);
const evaluate=s=>vm.runInContext(s,context), submit=id=>el(id).onsubmit({preventDefault(){}});
assert.equal(el('overview-calories').textContent,'1.420 kcal');
assert.match(el('day-summary').innerHTML,/880 kcal/);
assert.equal((el('month-grid').innerHTML.match(/data-day=/g)||[]).length,31);
evaluate("selected='2026-10-01';render()");assert.match(el('day-meals').innerHTML,/henüz öğün/);
Object.entries({'meal-id':'','meal-date':'2026-10-01','meal-category':'Öğle','meal-name':'<script>demo</script>','meal-portion':'1','meal-cal':'450','meal-protein':'20','meal-carb':'50','meal-fat':'10'}).forEach(([k,v])=>el(k).value=v);
submit('meal-form');assert.match(el('day-summary').innerHTML,/450 kcal/);assert.match(el('day-meals').innerHTML,/&lt;script&gt;/);
el('meal-id').value='4';el('meal-cal').value='500';el('meal-date').value='2026-10-02';submit('meal-form');assert.equal(evaluate("meals.filter(m=>m.date==='2026-10-01').length"),0);assert.match(el('day-summary').innerHTML,/500 kcal/);
el('weight-date').value='2026-10-17';el('weight-value').value='71.8';submit('weight-form');assert.equal(evaluate('weights.length'),5);assert.match(el('weights').innerHTML,/71.8 kg/);
el('blood-date').value='2026-10-17';el('blood-value').value='30';submit('blood-form');assert.match(el('blood-history').innerHTML,/Örnek aralıkta/);
el('ai-error').onclick();assert.match(el('ai-status').textContent,/ulaşılamıyor/);
el('generate-plan').onclick();assert.equal((el('plan-preview').innerHTML.match(/<details>/g)||[]).length,21);
// Dynamic buttons are created by innerHTML in a real browser.
el('save-plan').onclick();assert.equal(evaluate('planSaved'),true);assert.match(el('calendar-plan').textContent,/Tüketim kaydı değildir/);
el('goal-type').value='-200';submit('profile-form');assert.equal(evaluate('target'),2100);
console.log('PASS: sample totals, 31-day calendar, empty day, escaped meal input, add/edit/date move, weight replacement, reference boundary, AI fallback, 21-day approval, goal update.');
