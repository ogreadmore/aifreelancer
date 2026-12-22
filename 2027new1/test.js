(()=>{const icon=()=>"<svg aria-hidden=\"true\"><use href=\"#north\"/></svg>",team="<a class=\"row\" href=\"quickbooks-team.html\">Custom team training<svg aria-hidden=\"true\"><use href=\"#north\"/></svg></a>",kit="<a class=\"row\" href=\"quickbooks-kit.html\">Shopify payout training kit<svg aria-hidden=\"true\"><use href=\"#north\"/></svg></a>",back="<a class=\"simple\" href=\"quickbooks.html\">All QuickBooks help<svg aria-hidden=\"true\"><use href=\"#north\"/></svg></a>",actions=items=>'<div class="actions">'+items+'</div>';
 const cases=[
 {title:'Can you close May?',text:'Shopify and the bank each show P17 and P18. QuickBooks shows P17 twice. Every entry is $468. What would you tell your teammate?',
  choices:['Approve May. All three totals are $936.','Flag P17 as a possible duplicate and P18 as possibly missing. Check both deposits.','Rename the second P17 to make the lists agree.'],correct:1,
  why:'Matching totals can hide a duplicated or mislabeled deposit. Check the source records before changing either entry.'},
 {title:'Is the deposit short?',text:'Shopify shows $520 in charges, a $40 refund and $12 in fees. The bank and QuickBooks each show $468 with the same payout reference.',
  choices:['The payout matches. Document the calculation.','Report $52 missing from the bank.','Add a second $12 fee.'],correct:0,
  why:'$520 − $40 − $12 = $468. The deposit matches the net payout. The way the fees and refund were recorded is a separate check.'},
 {title:'What needs follow-up?',text:'Shopify sent P31 on May 31. QuickBooks shows a deposit, but the bank file ends that day without a matching credit.',
  choices:['Report the cash as lost.','Close the item because QuickBooks shows a deposit.','Keep it open. Assign someone to check the next bank activity by June 3.'],correct:2,
  why:'The bank file ends before you can confirm when the deposit cleared. Keep the reference, name an owner and set a follow-up date.'}
 ];
 function startTest(page,sheet){
   let count=0,score=0;
   const practice=page.querySelector('#practice'),title=page.querySelector('#sheet-title');
   const label=page.querySelector('.kicker');
   function draw(){
     const c=cases[count];
     label.innerHTML='<i></i>Free skills test / '+(c?(count+1)+' of '+cases.length:'Results');
     title.textContent=c?c.title:score+' of '+cases.length+' correct';
     if(!c){
       practice.innerHTML='<p>'+['Review the explanations and try another round.','Try the exercise again and check each reference and amount.','You caught two of the three. Try another round to revisit the missed check.','You spotted the duplicate, checked the payout math and kept the timing question open.'][score]+'</p>'+
         "<a class=\"row\" href=\"quickbooks-help.html\">One-on-one QuickBooks help"+icon()+"</a>"+team+actions('<button type="button" class="link-pill dark">Try again</button>'+back);
       const nextStep=document.createElement('a');nextStep.className='simple score-link';nextStep.href='#inquiry';nextStep.textContent='Ask about my results';nextStep.addEventListener('click',e=>{e.preventDefault();window.draftProject('I tried the Shopify payout quiz and got '+score+' of 3 correct. '+(score===3?'I’d like to discuss how our team checks payouts. ':'I’d like to work through a reconciliation example. '))});practice.append(nextStep);practice.querySelector('button').onclick=()=>{count=score=0;draw()};
     }else{
       practice.innerHTML='<p class="qb-case">'+c.text+'</p><div class="qb-choices">'+c.choices.map((answer,i)=>'<button type="button"><b>'+'ABC'[i]+'</b><span>'+answer+'</span></button>').join('')+'</div>'+
         '<div class="qb-feedback" tabindex="-1" role="status"></div><button class="link-pill dark qb-next" type="button" hidden>'+(count===cases.length-1?'See results':'Next question')+icon()+'</button><p class="qb-note">Fictional Shopify records. No login or uploads needed.</p>';
       const choices=[...practice.querySelectorAll('.qb-choices button')];
       const feedback=practice.querySelector('.qb-feedback'),next=practice.querySelector('.qb-next');
       choices.forEach((button,i)=>button.onclick=()=>{
         const correct=i===c.correct;
         if(correct)score++;
         for(const b of choices)b.disabled=true;
         choices[c.correct].classList.add('correct');
         if(!correct)button.classList.add('incorrect');
         feedback.innerHTML='<strong>'+(correct?'Correct.':'Review answer '+'ABC'[c.correct]+'.')+'</strong> '+c.why;
         next.hidden=false;
         feedback.focus({preventScroll:true});
         next.scrollIntoView({block:'nearest',behavior:'instant'})
       });
       next.onclick=()=>{count++;draw()}
     }
     if(count || score)title.scrollIntoView({block:"start"});if(document.activeElement!==document.body)title.focus({preventScroll:true})
   }
   draw()
 }

startTest(document.querySelector('#page'));})();