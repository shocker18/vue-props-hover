<script>
export default {
  props: {
    title: { type: String, required: true },
    count: { type: Number, default: 0 }
  }
}
</script>

<template>
  <div>{{ title }}</div>
</template>
