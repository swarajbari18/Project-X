# Logo: picture files, animation, and the notebook sketch

Swaraj's question on 24 November 2026: what kinds of graphics are there; should the logo be a PNG or JPG made by ChatGPT or Gemini from his sketch, or something made with code that moves a little when someone points at it; which gives more control and easier iteration; and what is lightest and easiest to use everywhere in the web app. The assistant researched it and answered on 24 November. The sketch critique (section 6) was held back and first shown on 28 November. The logo is the last step in the order of work, after the content and the name.

**Labels.** **Found:** from a source (listed at the end), read through search results or at the source. **My call:** the assistant's recommendation, not confirmed by Swaraj. **Unknown:** a question the research could not answer. **The assistant's reading:** its interpretation.

**Units.** A byte is 8 on/off switches, enough to hold one number from 0 to 255. A KB (kilobyte) is about a thousand bytes; an MB (megabyte) is about a million.

---

## 1. Two ways a picture is stored (Found)

**A grid of coloured dots ("raster").** The file stores the colour of every dot in the picture (each dot is called a pixel). PNG, JPG, WebP and AVIF are picture file types of this kind.
- Example: a 512 × 512 picture has 512 × 512 = 262,144 dots. Each dot is four numbers (red, green, blue, and how see-through it is), and each number takes one byte (a number from 0 to 255). So the raw grid is 262,144 × 4 = 1,048,576 bytes, about 1 megabyte, before the file is squeezed smaller.
- PNG compresses the file (stores it in fewer bytes) without losing anything.
- JPG compresses by throwing detail away. The loss shows as smudges where two colours meet sharply, and a logo is made of exactly such edges. JPG also cannot be see-through. So JPG is out for logos.

**Drawing instructions ("vector").** The SVG (Scalable Vector Graphics) file type stores the steps to draw the picture, as plain text, and the browser draws them at whatever size is needed. It stays sharp at any size.
- Example, a teal circle:
  ```html
  <svg viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="40" fill="teal"/>
  </svg>
  ```
  `viewBox` gives the drawing its own grid of 100 by 100 steps; the circle's centre is 50 steps across and 50 down; its radius is 40. In plain text each of these characters takes one byte, and there are under 100 of them, so the file is under 100 bytes.
- A web page measures sizes in its own "pixels". A phone screen has 2 or more of its physical light dots across, and 2 or more down, for each of those page pixels. So a dot-grid logo must store 2 to 3 times as many dots across and down to stay sharp. An SVG is simply redrawn at the screen's real number of dots.

## 2. Where the logo must appear, and what each place accepts (Found)

- **Inside web pages:** SVG.
- **The browser tab icon (favicon):** SVG works in Chrome, Edge, Firefox, and Safari from version 26 (September 2025). Keep a 32 × 32 `favicon.ico` too, because some tools only ever ask a server for that file name.
- **Google search results:** Google accepts BMP, GIF, ICO, PNG, JPEG, PPM and TIFF, not SVG; it recommends larger than 48 × 48.
- **iPhone home screen:** a PNG, 180 × 180.
- **Android, when a web app is added to the home screen:** PNGs of 192 × 192 and 512 × 512, plus one "maskable" version whose logo sits inside a centred circle 80% as wide as the icon, because Android cuts icons into shapes.
- **Link previews** (the picture a chat or social app shows when a link is pasted): a PNG or JPG of about 1200 × 630; none of the big platforms lists SVG.
- **Emails:** Gmail turns SVG into PNG before showing it, and Outlook's support is reported both ways. PNG avoids the question.
- Safari ignores the dark-mode colour switch inside an SVG tab icon (a WebKit bug open in 2026), so the tab icon must read well on light and dark tabs without it.

**My call:** one SVG master file. Every PNG copy is generated from it when the site is prepared for publishing. Only the master is ever edited.

## 3. Making it move (Found; My call)

From lightest to heaviest:
1. **SVG written into the page, plus CSS** (CSS is the rules language that tells a browser how things look and move). Nothing extra to download. When the SVG's text sits inside the page, each shape becomes a page element that CSS can address by name.
   ```html
   <svg class="logo" viewBox="0 0 100 100">
     <circle id="dot" cx="50" cy="60" r="20" fill="teal"/>
     <path id="tail" d="M50 40 C60 20, 80 20, 85 30" stroke="teal" fill="none"/>
   </svg>
   ```
   ```css
   @media (hover: hover) and (prefers-reduced-motion: no-preference) {
     .logo #tail { transform-origin: 50px 40px; transition: transform 250ms ease-out; }
     .logo:hover #tail { transform: rotate(-15deg); }
   }
   ```
   While the mouse pointer rests on the logo, the tail turns 15 degrees over a quarter of a second, and turns back when the pointer leaves. The outer `@media` line applies this only on devices with a mouse, and only if the person has not asked their device to reduce motion.
   - Turning, moving and fading (`transform`, `opacity`) only re-stack an already-drawn layer, often on the graphics chip; changing colours or line dashes redraws every frame, which can stutter on low-end phones.
   - An SVG loaded as a separate image file (`<img src="logo.svg">`) cannot be reached by the page's CSS; only the version written into the page can react.
2. **The browser's own animation function** (Web Animations API): nothing to download; written in TypeScript; for sequences or following the pointer.
3. **GSAP**, an animation code library: about 28 KB compressed; free for commercial use since 2025 under a licence its owner, Webflow, says it may change or revoke.
4. **Lottie:** animation made in Adobe After Effects and saved as a text file; the player code is 46 to 76 KB compressed; the newer dotLottie player also downloads a compiled program of about 492 KB.
5. **Rive:** its own editor, built for interactive characters (Duolingo uses it); the lightest player is about 129 KB of code plus 374 KB of a compiled program, and the recommended one about 1.2 MB; its files are not readable as text; free-plan exports show a Rive splash screen.
6. **GIF or video:** pictures played in order; CSS cannot start them when someone points; files are large.

**My call:** SVG plus CSS, moving only position, rotation and transparency. A logo file of a few KB should not need a player several times to hundreds of times its size, on the mid-range phones Swaraj expects the product's users to carry.

## 4. Control and iteration (Found; My call)

- AI image tools (ChatGPT, Gemini) give a dot grid. Each edit repaints the picture; a 2025 test of an OpenAI image model found it "often over-modifies irrelevant image regions."
- To animate a generated picture it must first become SVG. Tracing programs follow the edges between colours and produce shapes grouped by colour, often with many points, with no part named "leaf" or "tail" for animation to address.
- The usual professional path: sketch on paper ("I always start on paper", Aaron Draplin); photograph it; place the photo as a faded, locked bottom layer in a vector editor; redraw over it with as few points as possible; test at 16 × 16; save as SVG.
- Writing the SVG as text, by hand or with an AI that writes code, works for simple geometric shapes and gets worse for complex natural curves.
- Free editors on Linux: Inkscape (saves SVG as its own format) and Figma (free plan, in the browser). Affinity is free but has no Linux version.

**My call:** use AI image tools, if at all, only for rough tries. Build the final logo as SVG with named parts, redrawn over the sketch in Inkscape or Figma, or written as text if the shapes are simple. In SVG, changing one curve changes a few numbers on one line of text, and git (the tool that records every change to the project's files) shows exactly that line.

## 5. Four things the design must handle (Found)

1. **Phones have no mouse pointer to rest on things.** On a phone the hover condition is false, and a tap can leave a hover effect stuck. MDN notes some Samsung phones wrongly report that they can hover. The playful moment needs another trigger on phones.
2. **Reduce motion.** Phones and computers have a setting that asks apps to cut animation. The web accessibility rules (WCAG 2.2.2) add: motion that starts by itself, lasts more than 5 seconds, and runs beside other content must be stoppable; motion that starts when someone points at something counts as starting by itself. An animation under one second, with no loop, stays far inside that limit.
3. **16 × 16.** Refactoring UI: shrink a detailed logo to tab-icon size and "it all turns to mush"; "redraw a super simplified version of the logo at the target size." Iconfactory fixed its own icon by removing detail and thin lines. Expect a full logo, a tiny version, and a one-colour version.
4. **Owning an AI-made logo.** US Copyright Office (January 2025): AI output is protected only where a human decided its expressive parts, "not the mere provision of prompts"; the Supreme Court declined to hear the Thaler challenge in March 2026. India's Copyright Act names "the person who causes the work to be created" as the author of computer-generated work. OpenAI's terms: "output may not be unique and other users may receive similar output"; Google's Gemini API terms: Google "may generate the same or similar content for others". A 2026 Sony AI study found company logos were the protected material image models refused least and reproduced most.

**Unknown.** How Rive and Lottie perform on a current mid-range Android phone (the only test found used a 2014 phone); whether iPhones accept SVG for the home-screen icon.

## 6. The notebook sketch (assistant's reading; first shown to Swaraj on 28 November)

- **What it shows.** The lowercase "t" stem curls down and around into a circle of vine; the "d" rises on the right, arcs over the top, and ends in a hanging sprout; the "e" and "n" sit inside with spiral curls and small leaves; one large shaded leaf crosses the top-left.
- **Legibility.** At first glance the assistant read a vine circle around "e", "n" and a round third letter it could not name. It found that the round letter is the bowl of the "d", whose tall stroke is the vine arching over the top, and that the left side of the circle is the "t", only by tracing the strokes. A stranger may not read "tend".
- **Small sizes.** The spirals, the small leaves (at the hanging sprout, inside the last letter, and at the bottom curl) and the thin pencil lines disappear at small sizes. It needs a much simpler small version, perhaps the circle and one leaf.
- **Calm versus decoration.** Many ornaments at once conflicts with a line in Swaraj's product-design study notes, written there as an example for Tend: "the one playful moment speaks on invitation and leaves." In plain words: playfulness appears when someone invites it, such as pointing at the logo, and then goes away. The ornaments could become the animation instead: the leaves unfold when someone points at or taps the logo.
- **What it signals.** Vine imagery may read as a gardening or landscaping business.
- **Shape.** A circle suits app icons, round profile pictures and Android's circular cut.

---

## Sources

- MDN, image file types: https://developer.mozilla.org/en-US/docs/Web/Media/Formats/Image_types
- MDN, including vector graphics in HTML: https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Including_vector_graphics_in_HTML
- caniuse, SVG favicons: https://caniuse.com/link-icon-svg
- WebKit, Safari 26.0: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
- WebKit bug 309949 (dark-mode SVG favicons): https://bugs.webkit.org/show_bug.cgi?id=309949
- Google Search favicon requirements: https://developers.google.com/search/docs/appearance/favicon-in-search
- web.dev, maskable icons: https://web.dev/articles/maskable-icon
- web.dev, compositor-only properties: https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count
- caniemail, SVG in email: https://www.caniemail.com/features/image-svg/
- GSAP licence: https://gsap.com/standard-license/
- Rive pricing and web runtimes: https://rive.app/pricing, https://rive.app/docs/runtimes/web/web-js
- lottie-web: https://github.com/airbnb/lottie-web
- GIE-Bench: https://arxiv.org/abs/2505.11493
- Aaron Draplin: https://creativemarket.com/blog/aaron-draplin-design-tips
- Iconfactory on 16 × 16 icons: https://blog.iconfactory.com/?p=1704
- US Copyright Office, AI report part 2: https://www.copyright.gov/newsnet/2025/1060.html
- Supreme Court docket 25-449: https://www.supremecourt.gov/docket/docketfiles/html/public/25-449.html
- OpenAI terms: https://openai.com/policies/terms-of-use/
- Gemini API terms: https://aistudio.google.com/docs/terms
- Sony AI study: https://arxiv.org/abs/2607.02582
- Refactoring UI, in the project's copy: `Things to look at/refactoring_ui_book.md`
