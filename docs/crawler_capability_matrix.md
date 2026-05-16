# Crawler Capability Matrix (Platform Adapter Capability v2)

This is the working matrix for task-oriented adapter capability checks.

| platform | search | detail | comments | nested_comments | creator | mock | public_mode | official_api_planned | safety_notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| generic_web | no | yes | no | no | no | no | yes | no | Safe HTTP/HTML extraction only. |
| bilibili | no | yes | yes | yes | no | yes | no | yes | Mock-only selectorless task output path. |
| reddit | no | no | yes | yes | no | no | yes | no | Public JSON only. |
| weibo | no | no | yes | yes | no | no | yes | no | Public JSON only. |
| the_paper | no | yes | no | no | no | no | yes | no | Article profile extraction only. |
| jiemian | no | yes | no | no | no | no | yes | no | Article profile extraction only. |

## Capability meaning

- `mock`: adapter can run without live platform network.
- `public_mode`: adapter currently exposes safe public content/comments logic.
- `official_api_planned`: planned real-mode work is documented but not active.
- `nested_comments`: returned comments may contain nested replies in `replies`.

## Next step

The next expansion phase will add `search` and `creator` capabilities for safe public
sites only, while preserving this matrix structure.
