# Index - knowledge base files for conversation-manager experiments

Built 18 Dec 2026 by walking every file of the knowledge base (four read-only cataloguing co-agents, one per partition, plus the root research folders), then merging.

**Legend.** CORE = open it when designing or judging the experiments. USEFUL = it constrains what an experiment may conclude. CONTEXT = background you read once. Everything not listed was marked NONE (identity work, logo reader tests, market findings, channel compliance, meeting/journey duplicates and similar) and is deliberately left out.

## 1. The loop we are testing

- `knowledge_base/Level 2/the_product_loop/how_does_the_product_loop_work.md` (CORE) - the four loops, the stages, the one AI stage in the conversation manager, the effort table.
- `knowledge_base/Level 2/the_product_loop/the_product_loop_design_tests.md` (CORE) - 37 walks with expected stages, endings and AI-call counts: the seed of the golden set.
- `knowledge_base/Level 2/the_product_loop/the_product_loop_conversation_and_discoveries.md` (CORE) - why the loop is not a technical ReAct loop.
- `knowledge_base/architecture/constructed_architecture_from_section12/build_view/conversation_manager.md` (CORE) - the conversation manager's own work, its artifact and fixed-code checks.
- `knowledge_base/architecture/constructed_architecture_from_section12/build_view/overview.md` (USEFUL) - build order, parts, writer table.
- `knowledge_base/architecture/constructed_architecture_from_section12/decision_view/the_decisions.md` (USEFUL) - the 25 decisions; a single autonomous ReAct loop is rejected as the product loop and kept only as gathering's explore step.
- `knowledge_base/architecture/section_8_interaction_model.md` (USEFUL) - run steps, routing, saves, the golden-scenario gates.
- `knowledge_base/architecture/section_7_boundary_model.md` (USEFUL) - the parts and who writes what.
- `memory_and_knowledge_drafts/43_loops_rebuilt.md`, `49_step2_...`, `50_step3_...`, `51_design_tests_and_levels.md`, `53_pl_codes_block.md` (CORE/USEFUL) - the stage-by-stage rebuild, the S/H/X/R walks with findings F1-F20, and the PL codes.

## 2. Understanding the arrival (the one AI stage)

- `knowledge_base/Level 2/understanding_the_situation/what_does_it_mean_to_understand_what_a_customer_is_actually_asking.md` (CORE)
- `knowledge_base/Level 2/understanding_the_situation/how_do_we_recognise_ambiguity_and_uncertainty.md` (CORE)
- `knowledge_base/Level 2/understanding_the_situation/how_do_we_determine_which_information_is_relevant_to_the_current_situation_and_which_information_should_be_ignored.md` (CORE)
- `knowledge_base/Level 2/understanding_the_situation/how_do_we_determine_whether_multiple_messages_belong_to_the_same_situation_and_whether_two_seemingly_different_conversations_are_actually_related.md` (CORE)
- `knowledge_base/architecture/constructed_architecture_from_section12/responsibility_view/understanding_and_routing.md` (USEFUL)
- `knowledge_base/architecture/constructed_architecture_from_section12/behaviour_view/kind_08_unclear_message.md` (USEFUL)

## 3. Memory and context engineering (the packages before each stage)

- `knowledge_base/Level 2/memory_and_knowledge/how_do_we_assemble_context_for_each_situation_phase.md` (CORE)
- `knowledge_base/Level 2/memory_and_knowledge/how_does_memory_and_knowledge_work_with_the_loops.md` (CORE)
- `knowledge_base/Level 2/memory_and_knowledge/how_should_memory_be_retrieved.md` (CORE)
- `knowledge_base/Level 2/memory_and_knowledge/memory_and_knowledge_level_1_framing.md` (CORE)
- `knowledge_base/Level 2/memory_and_knowledge/memory_and_knowledge_design_tests.md` (CORE) - 52 walks with a process rubric.
- `knowledge_base/Level 2/memory_and_knowledge/how_do_we_evaluate_automatic_learning.md` (CORE)
- `knowledge_base/Level 2/memory_and_knowledge/can_tend_learn_automatically.md` (CORE) - training traces vs audit-only traces.
- `memory_and_knowledge_drafts/20_level2_memory_agency.md` (CORE)

## 4. Prompts and the constitution

- `knowledge_base/Level 2/prompt_constitution/understanding_the_prompt_constitution.md` (CORE) - four text layers; rules never enter text; the optimizer boundary.
- `knowledge_base/Level 2/prompt_constitution/prompt_constitution_conversation_and_discoveries.md` (CORE)

## 5. What the model may and may not decide (hard limits on any experiment)

- `knowledge_base/Level 2/trust_and_evidence/how_do_we_represent_confidence_without_pretending_certainty.md` (CORE) - progress is a structured evidence-state change, never the model's self-assessment.
- `knowledge_base/Level 2/gathering_information/relationship_between_understanding_and_gathering_information.md` (CORE) - gathering is one bounded pass; sufficiency is decided only at the decision point.
- `knowledge_base/Level 2/authority_and_ownership/when_is_tend_allowed_to_perform_an_action.md`, `when_must_tend_ask_for_approval.md` (USEFUL)
- `knowledge_base/Level 2/decision_making/` all ten files (USEFUL)
- `knowledge_base/Level 2/failure/`, `time/`, `coordination/`, `human_collaboration/` - the files marked USEFUL in the walk (loop endings, waits, recovery, escalation).
- `knowledge_base/architecture/constructed_architecture_from_section12/constraint_view/the_rules_that_always_hold.md` (USEFUL)
- `knowledge_base/architecture/section_9_scratch/14_llm_behaviour.md` (USEFUL) - the model as a bounded proposal-maker.

## 6. Evaluation, evidence, test design

- `knowledge_base/Level 2/explainability_and_observation/understanding_all_explainability_and_observation_questions.md` (CORE) - the baseline ladder (base model -> prompt -> tools -> harness -> memory -> fine-tuning -> routing) and the two-hull guard.
- `knowledge_base/Level 2/explainability_and_observation/how_do_we_observe_the_health_of_the_overall_system.md` (CORE)
- `knowledge_base/Level 2/explainability_and_observation/how_do_we_recognise_that_the_system_is_behaving_unexpectedly.md` (CORE)
- `knowledge_base/Level 2/explainability_and_observation/explainability_and_observation_conversation_and_discoveries.md` (CORE)
- `knowledge_base/research/observability_explainability_and_finetuning_research.md` (CORE) - the eval discipline and the training-data contract.
- `knowledge_base/research/harness_engineering_quality_vs_determinism_research.md` (CORE)
- `knowledge_base/research/quality_vs_determinism_conversation_and_discoveries.md` (CORE)
- `research_insights.md` (CORE) - Part 2 is the eval and simulation plan.
- `story_registry.md` (USEFUL) - the story corpus scenarios are drawn from.
- `knowledge_base/agent_harness_study.md` Part 7 (CORE) - improving the system, the rung ladder, golden scenarios.

## 7. Prompt engineering vs fine-tuning

- `knowledge_base/research/observability_explainability_and_finetuning_research.md` (CORE)
- `knowledge_base/Level 2/authority_and_ownership/authority_and_ownership_conversation_and_discoveries.md` (USEFUL) - learning stays out of weights; behaviour belongs in weights.
- `knowledge_base/Level 2/explainability_and_observation/what_information_should_only_be_visible_to_administrators.md` (USEFUL) - reasoning kept for tuning and adapters.
- `Things to look at/evoharness_rl_self_evolving_runtime_harness.md` (CORE) - same model: prompt 56.4% -> SFT 68.6% -> SFT+GRPO 96.9%.
- `Things to look at/hermes-agent-self-evolution/PLAN.md` (CORE) - a full GEPA prompt-optimization loop with golden sets, gates and held-out splits.
- `Things to look at/ai_agents_in_depth_harness_engineering_practice.md` (CORE) - Chapter 2 on prompting, Chapter 8 on post-training (SFT, RL, LoRA).

## 8. Loop vs graph vs context vs prompt engineering (the vocabulary)

- `Things to look at/ai_agents_in_depth_harness_engineering_practice.md` section 1.2.1 - the five waves: prompt, context, harness, loop, graph engineering.
- `Things to look at/prime_agent_self_improving_rlm_harness.md` (CORE) - the harness as membrane; comparisons at fixed expenditure.
- `Things to look at/jit_agent_just_in_time_harness_evolution.md` (CORE) - harness as modules; 13 seed harnesses.
- `Things to look at/autosaddler_automatic_harness_optimization_from_traces.md` (CORE) - harness optimization from traces.
- `Things to look at/evoharness_rl_self_evolving_runtime_harness.md` (CORE)
- `knowledge_base/Level 2/memory_and_knowledge/memory_and_knowledge_level_1_framing.md` (CORE) - context engineering, not decision making.

## 9. ReAct baselines, scenario synthesis, model comparison

- `Things to look at/skill_state_explicit_execution_state_for_long_horizon_agents.md` (CORE) - prompt ReAct-style vs LangGraph-style baselines, budget-matched.
- `Things to look at/agent_seer_tool_specification_scenario_synthesis.md` (CORE) - generating graded scenarios and judge dimensions from tool specs.
- `Things to look at/automata_agent_traces_failure_and_next_step_prediction.md` (CORE) - trace-based failure prediction.
- `Things to look at/evoharness_rl_self_evolving_runtime_harness.md` (CORE) - ReAct baselines across four models.
- `Things to look at/slm_edge_agents_think_memory_and_edge_evaluation.md` (USEFUL) - small-model comparison for the modest model floor.
- `Things to look at/pi/packages/evals/` and `Things to look at/hermes-agent/evals/` (USEFUL) - working multi-model eval packages.
- `Things to look at/hermes-agent/` and `Things to look at/pi/` (USEFUL) - reference harnesses with provider-agnostic model layers.

## 10. Request limits and the shared language model allowance

- `knowledge_base/architecture/shared_language_model_allowance/level_1_problem.md`, `level_2_organisation.md`, `level_3_mechanism.md`, `high_level_architecture.md` (CORE)
- `knowledge_base/implementation_specs/shared_language_model_allowance/spec_01_send_times_and_saved_steps/low_level_spec.md` (CORE) and `implementation_pieces.md` (USEFUL)
- Status checked: the architecture and Spec exist; no code is built yet. Experiments do not need it; we pace ourselves against provider limits instead.

## 11. The viewer and the specs around it

- `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/low_level_spec.md` (USEFUL) - the dev log, run store, AI-call boxes, attempt comparison: where experiment outputs will be watched once it is up.
- `knowledge_base/implementation_specs/workbench/spec_01_bench_and_whiteboard/implementation_pieces.md` (CONTEXT)

## 12. Security constraints on prompts and evals

- `knowledge_base/Level 2/compliance_and_security/how_do_we_make_a_software_product_secure.md` (USEFUL)
- `knowledge_base/Level 2/compliance_and_security/the_security_audit_framework.md` (USEFUL)
- `knowledge_base/research/security_tenant_isolation_and_llm_deep_dive_transcript.md`, `security_taxonomy_grok_breadth_transcript.md` (CONTEXT) - injection corpus, must-stay-red suites, token/hop caps.

## 13. Product framing (read once)

- `knowledge_base/Product_Vision.md`, `knowledge_base/Level1_Problem_Framing_or_Expansion.md`, `knowledge_base/architecture/what_is_already_settled.md` (USEFUL)

## The reading path for the first experiment

If you open nothing else: the product loop -> its 37 walks -> understanding the situation (its four files) -> memory's context assembly -> the prompt constitution -> the observability research record -> the harness study Part 7 -> `research_insights.md` Part 2. That chain takes you from "what the loop is" to "how it will be measured".
