# General instructions

Standing instructions for all work in this repository. For the project overview, development setup,
and engineering team, see the [README](README.md); for the design and iteration roadmap, see the
[development plan](docs/PLAN.md).

## Precedence

Where older process prose conflicts with these instructions, these instructions take precedence.

## Documentation is code

Documentation changes are code. They follow the same code review, pull request, and merge rules as
any other change.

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
