/* The AGSAC application form, shared by the public page (apply.html) and Teneral's Applications view.
   This is a first draft built from what the council needs; replace or reorder fields here to match the current
   Microsoft Form, and both pages follow. type: text, email, tel, select, textarea, checks, file, agree. */
'use strict';
const FORM_FIELDS = [
  { section: 'About you' },
  { id: 'firstName', label: 'First name', type: 'text', req: true, half: true },
  { id: 'lastName', label: 'Last name', type: 'text', req: true, half: true },
  { id: 'preferredName', label: 'Preferred name (if different)', type: 'text', half: true },
  { id: 'pronouns', label: 'Pronouns (optional)', type: 'text', half: true },
  { id: 'email', label: 'Your email', type: 'email', req: true, half: true, hint: 'Use an email you check. Council updates come here.' },
  { id: 'phone', label: 'Your mobile phone', type: 'tel', half: true },
  { section: 'Your school' },
  { id: 'school', label: 'High school', type: 'text', req: true, half: true },
  { id: 'district', label: 'School district or charter', type: 'text', half: true },
  { id: 'city', label: 'City', type: 'text', req: true, half: true },
  { id: 'grade', label: 'Grade this school year', type: 'select', options: ['9', '10', '11', '12'], req: true, half: true },
  { section: 'Why the council' },
  { id: 'why', label: 'Why do you want to serve on the Attorney General’s Student Advisory Council?', type: 'textarea', req: true, hint: 'A short paragraph is plenty.' },
  { id: 'interests', label: 'Which issues matter most to you?', type: 'checks', options: ['Online safety', 'Consumer protection and scams', 'Drug prevention', 'Mental health', 'Human trafficking awareness', 'Civic engagement', 'Law careers', 'Other'] },
  { id: 'project', label: 'Do you have an idea for a legacy project? (optional)', type: 'textarea', hint: 'Every member completes a legacy project during the year. Ideas can change.' },
  { id: 'heard', label: 'How did you hear about the council?', type: 'select', options: ['A teacher or counselor', 'A friend', 'A current or past member', 'Social media', 'The AG’s website', 'Other'] },
  { id: 'shirt', label: 'T-shirt size', type: 'select', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], half: true },
  { id: 'access', label: 'Anything we should know to help you take part? (optional)', type: 'text', half: true, hint: 'Accessibility, dietary needs, transportation.' },
  { section: 'Parent or guardian' },
  { id: 'parentName', label: 'Parent or guardian name', type: 'text', req: true, half: true },
  { id: 'parentEmail', label: 'Parent or guardian email', type: 'email', req: true, half: true },
  { id: 'parentPhone', label: 'Parent or guardian phone', type: 'tel', half: true },
  { id: 'slip', label: 'Signed parent permission slip', type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.heic,.doc,.docx', hint: 'PDF or a clear photo. If you don’t have it yet, you can send it later, but you need it before your first meeting.' },
  { id: 'agree', label: 'I confirm the information above is accurate, and my parent or guardian knows I am applying.', type: 'agree', req: true },
];
const appName = (d) => `${d.preferredName || d.firstName || ''} ${d.lastName || ''}`.trim();
