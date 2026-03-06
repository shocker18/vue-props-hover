<script setup lang="ts">
interface CardProps {
  title: string
  subtitle?: string
}

defineProps<CardProps>()
</script>

<template>
  <div>{{ title }}</div>
</template>
