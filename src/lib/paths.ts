/** Forms fill the phone screen, so the tab bar steps aside for them and updates wait. */
export const isForm = (pathname: string) => /^\/(tasks|plans|money(?!\/savings\/)|home\/(items|chores|bills)|school\/(deadlines|notes))\/|\/(new|edit|name|backup)$/.test(pathname)
