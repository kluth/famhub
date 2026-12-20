import { enhance, type SubmitFunction } from '$app/forms';
import type { Attachment } from 'svelte/attachments';

/** `enhance` als Svelte-Attachment: `<form {@attach enhanced()}>` */
export function enhanced(submit?: SubmitFunction): Attachment<HTMLFormElement> {
	return (form) => {
		const action = enhance(form, submit);
		return () => action.destroy();
	};
}
