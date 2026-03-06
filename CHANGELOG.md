# Changelog

All notable changes to **Vue Props Hover** will be documented in this file.

## [0.0.1] - 2026-03-05

### Added
- Hover over Vue 3 component tags to see all props (type, required, default)
- Hover over attributes to see single prop details
- Warning with suggestions when hovering over unknown props
- Support for `defineProps<T>()` (type-based)
- Support for `defineProps({ ... })` (runtime)
- Support for Vue 3.5+ destructuring defaults (`const { prop = value } = defineProps<T>()`)
- Support for `withDefaults(defineProps<T>(), { ... })`
- Support for Options API `props: { ... }`
- Smart component file resolution (imports, aliases, conventions, workspace search)
- File-based caching with FileSystemWatcher invalidation
