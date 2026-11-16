# How landing pages are made today, and what is wrong with ours

Research gathered on 24 November 2026, for Swaraj's request: "research extensively on how to make content for businesses. Tell me what everyone says, and we will not do that. That will be our marker." The marker that came out of it is one test for every part of a page: remove the part; does the reader now understand less, or does he only click less? The full rules are in `content_principles.md`.

**Labels.** **Found:** from a source (links at the end). **Reading:** the assistant's interpretation.

---

## 1. What everyone says (Found; this is the baseline, not a model)

Sources: the top-ranking guides, mostly from companies that sell marketing or website tools (Unbounce, HubSpot, Lovable, Leadfeeder, Userpilot, Thrive Themes), read through search results, copywriting-formula sites, Product Hunt's own launch guide, and video agencies.

**The standard page, top to bottom.**
1. A "hero" section — the first screen — with a headline, a subheadline, one button and an image, judged on whether it "communicates value in 3 seconds" (Leadfeeder).
2. A strip of customer logos or press mentions under the hero.
3. "Benefits, not features": "Your visitors don't care about features, really—they care about the benefits your features provide" (Unbounce).
4. Testimonials, with proof placed "right next to the CTA" (the button) so visitors hesitate less (Userpilot).
5. Pricing, usually as tiers.
6. Frequently asked questions.
7. The same button repeated at the bottom.

**The writing formulas.** AIDA (attention, interest, desire, action) and PAS (problem, agitate, solution); "agitate" means making the reader feel the pain more sharply before showing the product.

**The tricks that now have names ("deceptive patterns", catalogued at deceptive.design and used by regulators).** Fake urgency (a countdown that isn't real); fake scarcity ("3 spots left"); hidden costs (charges that appear only at the last step); confirmshaming (a "no" button worded to make you feel bad); hard-to-cancel flows; fake social proof; sneaking things into the basket.

**Product Hunt** (a site where new products launch and are voted on each day). Its own guide: at least two gallery images, recommended size 1270 × 760; and 70% of products that reached Product of the Day, Week or Month had a first comment by the maker (a pattern among winners, not proof that the comment caused the win). Third-party guides add: a tagline under 60 characters, "benefit-focused"; 3 to 6 images; launch on Tuesday or Wednesday.

**Launch videos.** Agency guides: hook the viewer in the first 2 to 8 seconds; follow problem–agitate–solution; 60 to 90 seconds for a landing page, up to 3 minutes; put the value in the first five seconds so it works with the sound off.

## 2. How people actually read (Found)

- **Nielsen Norman Group** (a research firm that tests how people use websites), 1997: a travel website rewritten to be concise scored 58% higher in measured usability, scannable 47% higher, plain non-promotional language 27% higher, and all three together 124% higher, than the promotional original. Their explanation: "promotional language imposes a cognitive burden on users", who must separate fact from exaggeration. A later rewrite of Sun's pages, cut to 54% of the length with adjectives and unproven claims removed, scored 159% better. The studies are old and small.
- **Nielsen Norman Group, 2008:** on an average page visit, people have time to read at most 28% of the words; about 20% is more likely (from visit times measured in 2005).
- **The F-pattern:** people scan a page in an F shape when nothing on it draws the eye to meaningful content; still found on desktop and mobile in recent eye-tracking.
- **Stories and persuasion (Green and Brock, 2000; reported, from an encyclopedia summary):** readers absorbed in a story ("transported") are persuaded more and question the story's claims less; how strong the arguments are matters less inside a story. Some later studies did not get the same result.
- **Worked examples (Sweller and Cooper, 1985; from the assistant's knowledge, not checked in this research):** people new to a topic learn faster from an example worked step by step than from solving problems alone.

## 3. Reading: what the baseline does to a reader

- Most of the standard page is built to move the reader towards the button, not to help him understand. A benefit with no mechanism ("save hours every week") lets each reader imagine a different product, which is the misreading Swaraj described: content "open to interpretation" so that "you just try the product out and you become a customer".
- Some conventions do serve understanding: saying what the product is, who it is for, and what to do next; showing the real product; a visible price. Inverting them would make the page less clear. That is why the marker in `content_principles.md` is one test, not a list.

## 4. What is wrong with today's usetend.in (Found: the site read with `curl` on 24 November 2026, its pitch-deck page, its source code, and the landing-copy document; the judgements are marked Reading)

- **The words.** Headline: "Your business runs on relationships. Stop losing them." Subheadline: "Tend is the relationship intelligence engine for small businesses. It remembers every conversation, drafts the follow-up you keep forgetting, and makes sure nothing falls through the cracks — without replacing your judgment." Swaraj: this describes "a very small subset" of the product.
- **The category (Reading).** "Relationship intelligence engine" is a category a buyer cannot picture.
- **The numbers.** "78% of customers buy from whoever responds first", "42 hrs" average reply time, and "$126K" lost a year each name a source on the page ("Harvard Business Review", "Forbes / InsideSales", "Internal research"), but none links to a study a reader could check, and the $126K figure is internal. The project's own earlier research already judged the 78% figure: "folklore" (`knowledge_base/research/RESEARCH_BRIEF.md`) and "no traceable primary source" (`knowledge_base/research/channel_compliance_matrix.md`).
- **No exit.** No price, nothing about who it is not for.
- **The target.** Service businesses first (landscaping, heating and cooling, contractors); the pitch deck names US service businesses as the first market.
- **The look.** Dark background, cream text, serif headings (Cormorant Garamond), one sage-green accent (#7A9E7E); the logo is a seedling emoji next to "Tend"; the browser tab icon is the same emoji inside an SVG.
- **Technical faults.** The link-preview picture is named `og-image.png` but its first bytes (`ff d8 ff e0 … JFIF`) are a JPG's, and it is square (1024 × 1024) where link previews expect about 1200 × 630. The addresses `/apple-touch-icon.png` and `/manifest.webmanifest` return the home page, because every unknown address returns the home page. There is no privacy or terms page.
- **A line that plants a false belief (Reading).** The landing-copy document in Swaraj's other repository (`Tend/docs/Tend_Landing_Page_Copy.md`) says: "Tend drafts and waits. You approve everything." The product's written design says it acts on its own inside limits the business sets, and asks a person beyond them. The live page's questions-and-answers section is closer: "Tend's autonomy is fully configurable."

---

## Sources

- Unbounce, landing-page copy: https://unbounce.com/landing-page-copywriting/
- HubSpot, landing-page writing tips: https://blog.hubspot.com/marketing/landing-page-writing-tips
- Leadfeeder, SaaS landing pages: https://www.leadfeeder.com/blog/saas-landing-pages-that-convert/
- Userpilot, SaaS landing pages: https://userpilot.com/blog/saas-landing-pages/
- Lovable, SaaS websites: https://lovable.dev/guides/saas-website-best-practices
- Thrive Themes, SaaS landing pages: https://thrivethemes.com/saas-landing-page-examples/
- Crazy Egg, AIDA and PAS: https://www.crazyegg.com/blog/aida-vs-pas/
- Deceptive patterns: https://deceptive.design/
- Product Hunt launch guide: https://www.producthunt.com/launch/preparing-for-launch
- Vidpros, launch videos: https://vidpros.com/product-launch-video/
- Supademo, demo videos: https://supademo.com/blog/sales/demo-video/
- Nielsen Norman Group, concise, scannable and objective writing: https://www.nngroup.com/articles/concise-scannable-and-objective-how-to-write-for-the-web/
- Nielsen Norman Group, how little users read (copy): https://faculty.washington.edu/farkas/TC510-Fall2011/NielsenHowLittleDoUsersReadDF.pdf
- Nielsen Norman Group, the F-pattern: https://www.nngroup.com/articles/F-shaped-pattern-reading-web-content/
- Transportation theory (Green and Brock): https://wikipedia.com/wiki/Transportation_theory_(psychology)
- usetend.in, read with `curl` on 24 November 2026
