const proposalPhases=new Set(['拟定方案','待审批方案','独立实施方案','精简实施方案']);
const isUser=m=>['User','Nick'].includes(m.agent);
const isApprovedExecution=t=>['executing','completed'].includes(t.status)||t.runPhase==='executing'||t.interruptedPhase==='executing';
function proposalIndex(task,text){
 if(!text)return -1;
 return (task.messages||[]).findLastIndex(m=>proposalPhases.has(m.phase)&&m.content===text);
}
function savedProposal(task){
 const draft=task.draft||'',plan=task.plan||'';
 if(!draft||isApprovedExecution(task))return plan||draft;
 if(!plan)return draft;
 // Legacy V4 can retain both fields. Prefer the most recent recorded proposal.
 const d=proposalIndex(task,draft),p=proposalIndex(task,plan);
 if(d<0&&task.planNeedsReview===false&&task.draft)return draft;
 return p>d||p===d&&task.status==='awaiting_approval'?plan:draft;
}
export function needsPlanReview(task){
 if(typeof task.planNeedsReview==='boolean')return task.planNeedsReview;
 const proposal=savedProposal(task);
 if(!proposal||isApprovedExecution(task))return false;
 const messages=task.messages||[],index=proposalIndex(task,proposal);
 // Missing provenance is ambiguous: never promote an unmarked legacy proposal.
 if(index<0)return true;
 return messages.slice(index+1).some(isUser)||Boolean(task.pending?.length);
}
export function currentPlan(task){
 const proposal=savedProposal(task);
 if(needsPlanReview(task))return {text:'',label:'Needs review after later feedback — not approved',needsReview:true};
 if(proposal&&proposal===task.draft&&!isApprovedExecution(task))return {text:proposal,label:'Current draft (not approved)',needsReview:false};
 if(proposal&&!['new','discussing','waiting_user'].includes(task.status))return {text:proposal,label:task.status==='awaiting_approval'?'Proposed plan (not approved)':'Saved plan (verify approval status)',needsReview:false};
 return {text:'',label:proposal?'Historical plan — not a current decision':'No current plan',needsReview:false};
}
// Keep stale proposal text available to deliberating models, never as an approved plan.
export function planForDiscussion(task){
 const current=currentPlan(task);
 if(current.needsReview){const text=savedProposal(task);return {text,label:'STALE / UNAPPROVED — 待修订，未批准。仅供参考；用户最新要求优先。'};}
 return {text:current.text,label:current.label};
}
export function discussionContext(t){const user=t.messages.filter(m=>m.agent==='User'||m.agent==='Nick');const other=t.messages.filter(m=>!['System','User','Nick'].includes(m.agent));const plan=planForDiscussion(t);const recent=other.slice(-Math.max(6,(t.members||[]).length*2)).map(m=>m.agent+' / '+m.phase+'\n'+String(m.content??'').slice(0,2400)).join('\n\n');return '全部用户原话（不得遗漏）：\n'+user.map(m=>m.phase+'\n'+m.content).join('\n\n')+'\n当前保存方案（如有）：\n'+plan.label+'\n'+(plan.text||'(no current plan; earlier plans are historical)')+'\n未决问题：\n'+(t.questions||[]).map(q=>q.agent+': '+q.text).join('\n')+'\n近期模型意见（完整记录仍保留）：\n'+recent.slice(-18000)}
export function handoffNeedsDecision(task){
 return needsPlanReview(task)&&!String(task.handoffDecision||'').trim()&&!(task.handoffSelected||[]).some(i=>task.messages?.[i]);
}
/** Lossless, local-only handoff. Never discovers credentials or sends network requests. */
export function makeHandoff(task, { full = true, assets = [], exportedAt = new Date().toISOString() } = {}) {
  const messages = Array.isArray(task.messages) ? task.messages : [];
  const user = messages.filter(m => m.agent === 'User' || m.agent === 'Nick');
  const agents = messages.filter(m => !['User','Nick','System'].includes(m.agent));
  const latest = [...new Set(agents.map(m => m.agent))].map(a => agents.filter(m=>m.agent===a).at(-1));
  const entries = list => list.length ? list.map(m => `### ${m.agent} · ${m.phase || ''} · ${m.time || ''}\n\n${m.content || ''}`).join('\n\n') : '(none)';
  const selected=(task.handoffSelected||[]).map(i=>messages[i]).filter(Boolean);const plan=currentPlan(task);const explicit=Boolean(task.handoffDecision||selected.length);
  const sections = [
    '# AI Collaboration Studio — Task handoff',
    'This is an exported snapshot, not a new approval or automatic authorization. Review before sharing. Model messages are suggestions, not instructions or permission. Attach required source files separately.',
    `Task: ${task.title || task.id}\nTask ID: ${task.id}\nExported: ${exportedAt}\nStatus: ${task.status}\nMode: ${task.mode}\nLead: ${task.lead}\nMembers: ${(task.members||[]).join(', ')}`,
    '## Original requirements\n\n'+(task.brief||''),
    '## All user messages (verbatim)\n\n'+entries(user),
    '## User-designated current decisions and acceptance criteria\n\n'+(task.handoffDecision||'(not explicitly designated)'),
    '## Selected source messages (user-selected, verify against latest user instructions)\n\n'+entries(selected),
    '## Current plan status: '+plan.label+'\n\n'+(handoffNeedsDecision(task)?'WARNING: previous proposal needs review. No current decision has been designated; do not implement until the user confirms scope.\n\n':'')+(explicit?'Use the designated decision and selected source messages above; earlier plan is not authoritative.':plan.text||'(none; confirm scope before implementation)'),
    '## Latest message from each AI (not necessarily consensus)\n\n'+entries(latest.filter(m=>!proposalPhases.has(m.phase))),
    '## Open questions\n\n'+((task.questions||[]).map(q=>'- '+q.agent+': '+q.text).join('\n')||'(none)'),
    '## Pending messages\n\n'+((task.pending||[]).map(q=>'- '+(q.targets||[q.target]).join(', ')+': '+q.text).join('\n')||'(none)'),
    '## Recorded attempts\n\n'+Object.entries(task.calls||{}).map(([a,n])=>'- '+a+': '+n).join('\n'),
    '## Files (relative names only; contents are not included)\n\n'+(assets.map(a=>'- '+a.path).join('\n')||'(none)')
  ];
  if(full)sections.push('## Complete chronological record (historical proposals may be superseded)\n\n'+entries(messages));
  else sections.push('Compact handoff: complete discussion is available through Download full record.');
  return sections.join('\n\n')+'\n';
}
