import home from '@/content/home.json'
export const dynamic='force-static'
export function GET(){
 return new Response(['# '+home.h1,home.heroText,...home.sections.map(section=>'## '+section.title+'\n\n'+section.body)].join('\n\n'))
}
