'use client';
import {useState} from 'react';
import type {UiStrings} from '@/lib/ui-strings';
export function ContactForm({s}:{s:UiStrings}) {
 const [status,set]=useState('');
 const pending=status===s.sending;
 return <form className="messageForm" data-shipsite-contact aria-busy={pending} onSubmit={async e=>{
  e.preventDefault(); if(pending)return;
  const form=e.currentTarget;
  set(s.sending);
  try{
   const r=await fetch('/api/_site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
   if(!r.ok||!(await r.json()).ok)throw Error();
   form.reset();set(s.sent);
  }catch{set(s.sendError)}
 }}>
  <label>{s.replyEmail}<input type="email" name="email" autoComplete="email" required readOnly={pending}/></label>
  <label>{s.message}<textarea name="message" required maxLength={8000} readOnly={pending}/></label>
  <button type="submit" disabled={pending}>{pending?s.sending:s.send}</button>
  <p role="status" data-shipsite-status aria-live="polite">{status}</p>
 </form>
}
