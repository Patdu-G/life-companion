/** Forms fill the phone screen, so the tab bar steps aside for them and updates wait. */
export const isForm = (pathname: string) => /^\/(tasks|plans|people|money(?!\/savings\/)|home\/(items|chores|bills)|school\/(deadlines|notes)|health\/(meals|workouts))\/|\/(new|edit|name|backup|sleep)$/.test(pathname)
