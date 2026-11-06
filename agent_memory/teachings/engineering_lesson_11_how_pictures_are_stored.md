# Engineering lesson 11: How pictures are stored, and how a logo can move

**Taught on:** 24 November 2026, when Swaraj asked what kind of file his logo should be, and whether it could move a little when someone points at it.

**Why this lesson exists.** He wanted the kind of graphics that gives the most control, the lightest file, and the easiest use everywhere in the web app. The answer depends on how a picture is stored, and on what the browser does to draw it and move it.

**How I did it.** I read Mozilla's and Google's documentation for web developers (MDN and web.dev), Can I Use (a site that tracks what each browser supports), and the published download files of the animation tools, whose sizes were measured. The code below was not run for this lesson; it is standard HTML and CSS whose behaviour those documents describe.

**Labels:** **Fact** (from the sources at the end), **My reading** (my interpretation or recommendation).

---

## 1. Bytes, and the dots on a screen

A **byte** is 8 on/off switches. Eight switches can be set in 256 different ways, so one byte holds one whole number from 0 to 255.

A screen is a grid of tiny lights. Each light shows one colour. A colour is stored as four numbers, one byte each:
- how much red, from 0 to 255;
- how much green;
- how much blue;
- how see-through it is.

## 2. Kind one: storing every dot (raster)

A raster file stores the colour of every dot in the picture. Each stored dot is called a **pixel**. PNG, JPG and WebP are picture file types of this kind.

**Worked example.** A picture 512 pixels wide and 512 high:
1. 512 × 512 = 262,144 pixels.
2. Each pixel is 4 numbers, and each number is 1 byte: 262,144 × 4 = 1,048,576 bytes.
3. That is about a million bytes, one megabyte (MB), before the file is made smaller.

**Making the file smaller ("compressing").**
- PNG compresses without losing anything. One way: instead of writing "teal" 300 times in a row, it writes "teal, 300 times".
- JPG compresses by throwing away detail the eye rarely notices. The loss shows as smudges where two colours meet sharply.
- A logo is made of sharp edges between colours, so JPG damages exactly what a logo is. JPG also cannot be see-through. **My reading:** JPG is wrong for a logo.

## 3. A web page's "pixel" is not a screen's light

So far, a pixel has meant one stored dot in a picture file. A web page measures sizes in a different unit with the same name, which I'll call a page pixel. A phone packs its lights so tightly that the browser gives each page pixel 2 or more lights across, and 2 or more down (usually 2 or 3). MDN calls this number the device pixel ratio. **Fact.**

So a logo the page shows 32 page pixels wide covers 64 to 96 lights across the phone. To stay sharp, a raster logo must store one dot for each of those lights: 64 to 96 stored dots across. **My reading:** store raster logos at 2 to 3 times their page size, across and down.

## 4. Kind two: storing the drawing steps (vector)

A vector file stores the steps to draw the picture. SVG (Scalable Vector Graphics) is a vector file type, and it is plain text: letters and numbers any text editor can open.

**Worked example.** A teal circle:

```html
<svg viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="40" fill="teal"/>
</svg>
```

Reading it line by line:
1. Text inside angle brackets, like `<svg ...>`, is a **tag**. A tag marks one part of the page and its settings. `<svg>` opens a drawing; `</svg>` closes it.
2. `viewBox="0 0 100 100"` gives the drawing its own grid, 100 steps wide and 100 steps tall.
3. `<circle cx="50" cy="50" r="40" .../>` draws a circle whose centre is 50 steps across and 50 down, with a radius of 40 steps.
4. `fill="teal"` colours it teal.

In plain text, each of these characters takes one byte. There are under 100 characters, so the file is under 100 bytes, against about a million for the raster version. The browser draws the circle at whatever number of lights the screen has, so it is sharp on every screen. **Fact.**

## 5. Making one part of the logo move

**Names on shapes.** A tag can carry a name, written `id="..."`. A tag can also carry a group label, written `class="..."`.

```html
<svg class="logo" viewBox="0 0 100 100">
  <circle id="dot" cx="50" cy="60" r="20" fill="teal"/>
  <path id="tail" d="M50 40 C60 20, 80 20, 85 30" stroke="teal" fill="none"/>
</svg>
```

- The drawing carries the class `logo`. The circle is named `dot`. The curve is named `tail`.
- `<path>` draws by pen instructions in `d`. `M50 40` means "move the pen, without drawing, to 50 across and 40 down". In SVG, "down" counts from the top. `C60 20, 80 20, 85 30` means "draw a curve that ends at 85, 30, pulled toward the points 60, 20 and 80, 20".
- `stroke="teal"` colours the line; `fill="none"` leaves the inside empty.

**How CSS finds a shape.** CSS is the language that tells the browser how things look and move. When the SVG's text sits inside the page itself, the browser keeps a record for each tag in it, the same as for every other tag on the page. A CSS rule names the records it applies to:
- `.logo` means "anything with class `logo`";
- `#tail` means "the thing named `tail`";
- `.logo #tail`, with a space, means "the thing named `tail` inside something with class `logo`".

Each rule then lists settings inside curly brackets, as `setting: value;`.

```css
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .logo #tail {
    transform-origin: 50px 40px;
    transition: transform 250ms ease-out;
  }
  .logo:hover #tail {
    transform: rotate(-15deg);
  }
}
```

What each part says:
1. `transform-origin: 50px 40px;` means the tail turns around the point 50 across, 40 down (`px` is the page-pixel unit; inside this drawing it counts the drawing's own steps), where the pen started.
2. `transition: transform 250ms ease-out;` means any change to its turning takes 250 milliseconds (a quarter of a second), fast at first and slowing at the end.
3. `.logo:hover #tail` adds `:hover`, which means "while the mouse pointer rests on the logo".
4. `transform: rotate(-15deg);` means "turn 15 degrees". The minus sign means anticlockwise.
5. The outer `@media (...) { ... }` is a condition on the device. The rules inside apply only if the device's main way of pointing can rest on things (a mouse), and only if the person has not asked the device to reduce motion.

What the browser does:
1. The pointer rests on the logo, so the `:hover` rule now matches.
2. The browser turns the tail 15 degrees anticlockwise over a quarter of a second.
3. The pointer leaves, so the rule stops matching.
4. The browser turns the tail back, again over a quarter of a second.

**One catch.** If the SVG is loaded as a separate image file, with the tag `<img src="logo.svg">`, the browser keeps no records for its shapes on the page. The page's CSS cannot reach inside it, and only the version written into the page can move. **Fact.**

## 6. Why some animations are smooth and others stutter

The screen is redrawn many times a second; each redrawn picture is a **frame**. To make a frame, the browser works in three stages:
1. **Layout:** work out where everything goes.
2. **Paint:** colour in the pixels of each part.
3. **Composite:** stack the painted parts into one picture.

Turning, moving or fading a part skips layout and paint. In CSS these are `transform` (turn, move, resize) and `opacity` (how see-through, the fourth number from section 1). The browser takes the part it already painted and only re-stacks it, often on the phone's graphics chip, the part of the phone built for drawing. Little work per frame means the motion stays smooth.

Changing a colour, or a line's dash pattern, means painting again on every frame. On a low-end phone that work may not finish in time for the next frame, and the motion stutters. **Fact.**

**My reading:** animate the logo with SVG and CSS, moving only position, rotation and transparency. The heavier animation tools (GSAP, a code library for animation; Lottie and Rive, animation formats that need their own player code) make the phone download between about 28 KB (kilobytes, thousands of bytes) and 1.2 MB of extra code before anything moves, for a logo file of a few KB.

## 7. Two things phones change

- **No hover.** A phone has no mouse pointer resting on anything, so `(hover: hover)` is false and the hover rule never applies. Without that condition, a tap can switch the hover effect on and leave it on until the next tap elsewhere. The playful moment needs a different starting signal on phones, such as a tap. **Fact**, with the choice of signal open.
- **Tiny sizes.** A logo shrunk to a browser tab, 16 pixels across, loses its fine detail. It needs a simpler version drawn for that size. **Fact** (Refactoring UI, a design book in the project's reading folder).

---

## Sources

- MDN, image file types: https://developer.mozilla.org/en-US/docs/Web/Media/Formats/Image_types
- MDN, including vector graphics in HTML: https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Including_vector_graphics_in_HTML
- MDN, device pixel ratio: https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio
- MDN, the hover media feature: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/hover
- web.dev, animate only transform and opacity: https://web.dev/articles/stick-to-compositor-only-properties-and-manage-layer-count
- Refactoring UI, "Don't scale down icons": `Things to look at/refactoring_ui_book.md`
- The full research, with sizes and sources for the animation tools: `knowledge_base/content/logo_graphics_and_animation.md`
