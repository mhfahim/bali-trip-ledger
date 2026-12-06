import { toast } from 'sonner';

export async function copyText(text: string, quiet?: boolean) {
  try {
    await navigator.clipboard.writeText(text);
    if (!quiet) toast.success('Copied');
    return true;
  } catch {
    toast.error('Copy did not work here. Select the text and copy it.');
    return false;
  }
}
