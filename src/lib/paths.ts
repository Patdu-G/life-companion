/** Forms fill the phone screen, so the tab bar steps aside for them and updates wait. */
export const isForm = (pathname: string) => /^\/(tasks|plans|home\/(items|chores)|school\/(deadlines|notes))\/|\/(new|edit|name|backup)$/.test(pathname)
