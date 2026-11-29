<!-- A frame for the splitter's stories: two parts one above the other, the splitter sizing the one after it, as a share. -->
<script lang="ts">
  import Splitter from '../../src/Splitter.svelte';

  interface Props {
    /** The frame's height, in pixels: none, and it has no size. */
    height: number;
  }

  let { height }: Props = $props();
  let share = $state(0.4);
</script>

<div style:display="flex" style:flex-direction="column" style:height="{height}px" style:width="300px">
  <div style:flex="1">Above</div>
  <Splitter
    orientation="horizontal"
    scale="share"
    sizes="after"
    value={share}
    min={0.2}
    max={0.8}
    label="Resize the part below"
    onChange={(size: number) => {
      share = size;
    }} />
  <div style:flex-basis="{share * 100}%" data-testid="below">Below</div>
</div>
