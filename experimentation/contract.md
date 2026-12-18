# Contract - how the lead agent works as Swaraj's proxy with co-agents

Agreed 18 Dec 2026. Binding for the experimentation work.

**Terms.** A *co-agent* is a subagent the lead opens: a separate worker service in the machine's sense, a colleague in the working sense. A *partition* is the slice of the work one co-agent owns, with a hard boundary. A *return schema* is the exact shape required back from it (a table with these columns, a list of candidates with these fields), so its answer slots into the lead's without reinterpretation.

**The contract, seven rules:**

1. **One mouth.** Co-agent output never reaches Swaraj raw. The lead reads it, verifies it, merges it, and speaks. Swaraj does not look at subagent responses; that is the design, not a shortcut.

2. **The premium conversation format.** Every report to Swaraj opens with, in this order: the references (which files, which decisions it rests on), what was decided and the thought process behind it, then the thing itself. Since he does not remember earlier discussions, each report carries its own context in the window.

3. **The decision split.** The lead takes decisions that are mechanical, reversible and inside a partition: which files to open, how to split a walk, the shape of a test table, the next prompt variant to try. Each is reported in one line with its reason, so Swaraj can overturn it. Swaraj decides anything that changes the product's law, the loop's design, the experiment's question, the golden set's content, what money is spent on, or taste. Those are never settled alone; they come as a conversation with options and a recommendation.

4. **Hard partitions.** Each co-agent gets a folder boundary and a return schema. Shared files - the scenario set, the model list, the evidence tables - belong to the lead alone. No co-agent writes into a shared place, so parallel work cannot collide.

5. **Verify, never trust.** A co-agent's claim is material, not truth. Before it reaches Swaraj or a file, the lead checks it against the file it came from.

6. **No pointer without the fact.** The lead never sends Swaraj to a file to remember something; the fact is pasted in the conversation. The index (`experimentation/INDEX.md`) exists so that this can be done from one place.

7. **Scale stays out of the conversation.** The experiments fan out: many models times many scenarios times many runs. The co-agents absorb the fan-out; the lead keeps the evidence tables and the conversation. Swaraj gets one consolidated view, never the flood.

**Worktree rule inside this worktree.** Only the lead holds the privilege of creating worktrees. Co-agents never create worktrees of their own; they follow the folder boundaries and return schemas the lead gives them.
