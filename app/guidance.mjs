export const hints={
  'button-name':['Give each button visible text or an accurate accessible name. Hide icons from assistive technology when the text already describes the action.','<button type="submit">Subscribe</button>'],
  'document-title':['Use a concise, unique page title that describes what the page is for.','<head><title>The weekly shop | Northstar Market</title></head>'],
  'html-has-lang':['Set the language of the full document. Use lang on individual passages if their language differs.','<html lang="en">'],
  'image-alt':['Describe information-bearing images in context. Set alt="" only when the image is purely decorative or redundant with nearby text.','<img src="ornament.svg" alt="">'],
  'label':['Associate an explicit visible label with its matching control ID. A placeholder does not replace the label.','<label for="email">Email address</label>\n<input id="email" type="email">'],
  'color-contrast':['Choose foreground and background colors with a sufficient contrast ratio. For WCAG AA, normal text generally needs 4.5:1 and large text 3:1. Test default, hover, focus and disabled states.','/* Example on a white background */\n.help-text { color: #535353; }'],
  'link-name':['Make link text describe where it goes or what it does. Add a programmatic name if the link is icon-only.','<a href="/newsletter">Read the newsletter</a>']
};
export function guidance(rule){return hints[rule.id]??['Follow the linked rule documentation. Match the repair to the actual page context, then retest it and complete a manual review.',''];}
