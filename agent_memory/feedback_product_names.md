---
name: feedback-product-names
description: "Name everything so it says what it is in product terms, even if long, as long as it follows technical convention; technical names stop Swaraj understanding"
metadata:
  type: feedback
---

On 2026-11-04, asking what a column called `state` meant: "naming everything has to be very product oriented, because technical naming is fine, but I will not be able to understand and make sense of it a lot of time. It's fine if the name is long or something, as long as it follows the doesn't break the technical convention."

**Why:** he reads the code and the plans himself, and a name he must decode stops him. It repeats his earlier rule that names must say what a thing does. He also said not to Indianize names: Tend is a global product.

**How to apply:** in lessons, plans, tables, columns, indexes and modules, use names like `where_the_work_stands` and `find_a_persons_open_situations`, in the language's normal case style. Headings, steps and terms follow it too: name each after what it does, keep one name per thing, and keep codes out of visible text. Related: [[project-situation-record-rulings]].

**Implementing agent (`/code`):** the same rule applies to gate tests, gate scripts, constants, and error strings — not only product modules. Spec test-row ids such as `CL3-a` and `TS4-a` belong in `low_level_spec.md` and the manifest, not in file names, exports, constant names, or gate console lines. See `.cursor/skills/code/SKILL.md` section **Spec rule and test ids** and **Product names in code**.
