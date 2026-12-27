# General instructions

Standing instructions for all work in this repository. For the project overview, development setup,
and engineering team, see the [README](README.md); for the design and iteration roadmap, see the
[development plan](docs/PLAN.md).

## Precedence

Where older process prose conflicts with these instructions, these instructions take precedence.

## Documentation is code

Documentation changes are code. They follow the same code review, pull request, and merge rules as
any other change.

## Test-driven bug fixes

Fix a bug test-first. Add or update a test that reproduces the bug and asserts the desired behavior,
run it and confirm it fails for the expected reason, then change production code until the test
passes. The failing test and the fix ship together in the same pull request; do not make the fix
before the test exists.

## Should and must imply a test

When a prompt about a feature or bug uses the words "should" or "must", it always implies a test is
written to prove that condition. Add or update a test that asserts the condition and run it with the
change.

## Every request implies a pull request and merge

Every request made in a user prompt implies the pull request and merge process, even when the prompt
does not mention it. Carry the change through a feature branch, a pull request, and review, then merge
it once approved; do not stop at a local edit or commit.

## Isolate work in its own pull request

Always isolate work in its own pull request, never add it to an existing one. Each request starts a
new feature branch and a new pull request, even when an existing pull request touches the same files.

## Atomic work

All work is atomic. Every pull request is independent and contains exactly one idea. Never include
more than one idea in a pull request.

## Domain specialists

Work is done by specialists in their domain. Front-end work is done by front-end specialists,
database work by database specialists, and likewise for every domain.

## Continue the plan

While the plan has room, continue with the next iteration automatically once the work passes code
review and its pull request is merged. Do not wait for an explicit signal unless there is an open
question about fundamental design.

## Merge authority

The reviewer's approval authorizes a merge once checks are green and no review comment requires
human input. After the merge, the next plan iteration starts automatically without a human gate.
