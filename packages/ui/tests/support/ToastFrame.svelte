<!-- A toast with a button that shows it, for the stories. -->
<script lang="ts">
  import Toast from '../../src/Toast.svelte';

  interface Props {
    /** Told when its action is taken. */
    undone: () => void;
    duration?: number;
  }

  let { undone, duration = 6000 }: Props = $props();
  let open = $state(false);
</script>

<button
  type="button"
  onclick={() => {
    open = true;
  }}>
  Delete
</button>
<Toast
  bind:open
  message="Saved Filter 2 deleted"
  action={{ label: 'Undo', onAction: undone }}
  dismissLabel="Dismiss"
  {duration} />
