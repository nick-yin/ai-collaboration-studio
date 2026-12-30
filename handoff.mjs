export function currentPlan(task){
 const historical=task.plan||task.draft||'';
 if(task.planNeedsReview)return {text:'',label:'Needs review after later feedback'};
 if(task.draft)return {text:task.draft,label:'Current draft (not approved)'};
 if(task.plan&&!['new','discussing','waiting_user'].includes(task.status))return {text:task.plan,label:task.status==='awaiting_approval'?'Proposed plan (not approved)':'Saved plan (verify approval status)'};
 return {text:'',label:historical?'Historical plan — not a current decision':'No current plan'};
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
    '## Current plan status: '+plan.label+'\n\n'+(explicit?'Use the designated decision and selected source messages above; earlier plan is not authoritative.':plan.text||'(none; confirm scope before implementation)'),
    '## Latest message from each AI (not necessarily consensus)\n\n'+entries(latest.filter(m=>!['拟定方案','待审批方案','独立实施方案','精简实施方案'].includes(m.phase))),
    '## Open questions\n\n'+((task.questions||[]).map(q=>'- '+q.agent+': '+q.text).join('\n')||'(none)'),
    '## Pending messages\n\n'+((task.pending||[]).map(q=>'- '+(q.targets||[q.target]).join(', ')+': '+q.text).join('\n')||'(none)'),
    '## Recorded attempts\n\n'+Object.entries(task.calls||{}).map(([a,n])=>'- '+a+': '+n).join('\n'),
    '## Files (relative names only; contents are not included)\n\n'+(assets.map(a=>'- '+a.path).join('\n')||'(none)')
  ];
  if(full)sections.push('## Complete chronological record (historical proposals may be superseded)\n\n'+entries(messages));
  else sections.push('Compact handoff: complete discussion is available through Download full record.');
  return sections.join('\n\n')+'\n';
}
