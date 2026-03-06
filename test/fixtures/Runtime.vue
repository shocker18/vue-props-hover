<script setup>
defineProps({
  title: { type: String, required: true, default: 'Hello' },
  count: Number,
  items: { type: Array, default: () => [] }
})
</script>

<template>
  <div>{{ title }}</div>
</template>
