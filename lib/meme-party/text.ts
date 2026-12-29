const HALF = /[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g
/** At most `max` long, without leaving half an emoji behind: the database refuses those. */
export const cut = (text: string, max: number) => text.slice(0, max).replace(HALF, '$1')
