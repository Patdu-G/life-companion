// A made-up month for one person, so the checks have something in every part of the app.
const SCRIPT = `(async()=>{
const n=await new Promise(r=>{const q=indexedDB.open(localStorage.getItem('life-companion:database')||'life-companion');q.onsuccess=()=>r(q.result)})
const T='2026-12-24',d=k=>{const x=new Date(2026,11,24+k);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')}
let c=0;const id=()=>crypto.randomUUID(),b=()=>{const t=new Date(Date.now()-864e5+c++*1000).toISOString();return{id:id(),createdAt:t,updatedAt:t,deletedAt:null}}
const tk=JSON.parse(Object.entries(localStorage).find(([k])=>/auth-token\$/.test(k))[1]);const uid=tk.user?.id??JSON.parse(atob(tk.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub
const st=id(),wd=id(),dbs=id(),g1=id(),sv=id()
const R={
plans:[{title:'Gym',day:T,start:'07:00',end:'08:00'},{title:'Dentist',day:T,start:'14:00',end:'15:00'},{title:'Movie night',day:T,start:'19:30',end:'21:30'},{title:'Lunch with Tita Baby',day:d(2),start:'12:00',end:'14:00'},{title:'Group call',day:d(4),start:'16:00',end:'17:00'}].map(x=>({repeat:null,skipped:[],...x})),
subjects:[{id:st,title:'Statistics',classTimes:[{weekdays:[1,4],start:'10:00',end:'11:30',place:'Room 204'}]},{id:wd,title:'Web development',classTimes:[{weekdays:[5],start:'17:00',end:'19:00',place:'Lab 2'}]},{id:dbs,title:'Databases',classTimes:[{weekdays:[2],start:'13:00',end:'14:30',place:'Room 110'}]}].map(x=>({firstDay:'2026-08-03',lastDay:null,skipped:[],...x})),
deadlines:[{title:'Quiz on probability',subjectId:st,day:d(1)},{title:'Final project proposal',subjectId:wd,day:d(4)}].map(x=>({doneOn:null,...x})),
tasks:[{title:'Call the bank',day:T,doneOn:T},{title:'Buy wrapping paper',day:T},{title:'Pick a topic',goalId:g1,order:0,day:null,doneOn:d(-3)},{title:'Build the homepage',goalId:g1,order:1,day:null,doneOn:d(-1)},{title:'Write about two projects',goalId:g1,order:2,day:null},{title:'Ask someone to try it',goalId:g1,order:3,day:null},{title:'Put it online',goalId:g1,order:4,day:null}].map(x=>({doneOn:null,goalId:null,repeat:null,...x})),
goals:[{id:g1,title:'Finish my portfolio site',finishBy:'2027-01-31',doneOn:null},{title:'Read 6 books',finishBy:null,doneOn:null}],
entries:[3,4,4,5,0,2,3,1,2,3,4,4,0,0,3,4,5,5,4,2,3,4,4].map((m,i)=>m||i==4?{day:'2026-12-'+String(i+1).padStart(2,'0'),mood:m||null,text:i==22?'Finished the quiz review early. Mom cooked sinigang.':i==21?'Long day, but the group finally agreed on a topic.':i==20?'Rainy. Stayed in and cleaned my desk.':i==4?'Slept most of the day.':''}:null).filter(Boolean).concat([[-26,4],[-28,3],[-30,2],[-33,4],[-35,5]].map(([k,m])=>({day:d(k),mood:m,text:''}))),
ledger:[['in',1500000,'allowance','December',-20],['out',124000,'food','Groceries and lunch',-3],['out',48000,'transport','Jeep and train',-2],['out',35000,'school','Printing',-1],['out',149900,'bills','Internet',-6],['out',155100,'shopping','Gifts',-4]].map(([kind,amount,category,note,k])=>({kind,amount,category,note,day:d(k),forId:null})).concat([{kind:'out',amount:200000,category:'savings',note:'',day:d(-5),forId:sv}]),
bills:[{title:'Phone plan',amount:29900,day:T,repeat:null,doneOn:null},{title:'Internet',amount:149900,day:d(-6),repeat:null,doneOn:T}],
savings:[{id:sv,title:'New phone',target:1200000,finishBy:'2027-06-30',doneOn:null}],
limits:[{category:'food',amount:300000},{category:'transport',amount:100000},{category:'school',amount:150000}],
housebills:[{title:'Electricity',amount:215075,day:d(3),repeat:null,doneOn:null,doneBy:null,addedBy:uid}],
chores:[{title:'Take out the trash',day:T,repeat:null,forId:uid},{title:'Wash the dishes',day:T,repeat:null,forId:null},{title:'Clean the fridge',day:d(3),repeat:null,forId:uid}].map(x=>({addedBy:uid,doneOn:null,doneBy:null,...x})),
items:[['Rice','5 kg'],['Eggs','1 tray'],['Dish soap','']].map(([title,amount])=>({list:'groceries',title,amount,price:null,link:null,onList:true,addedBy:uid,tickedBy:null})),
lists:[{title:'Beach trip',addedBy:uid}]}
const t=n.transaction(Object.keys(R),'readwrite');for(const k in R)for(const x of R[k])t.objectStore(k).put({...b(),...x});await new Promise((r,f)=>{t.oncomplete=r;t.onerror=()=>f(t.error)});return 1})()`

/** Puts the sample entries on this device. */
export async function addSample(person) {
  if ((await person.js(SCRIPT)) !== 1) throw Error('The sample entries were not saved.')
}
