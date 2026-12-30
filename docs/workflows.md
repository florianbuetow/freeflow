# Run a workflow

Use the **Workflow** example to see a condition choose an output. Use **Flow Studio** when the next step depends on a person’s decision. Both exercises run locally with sample data.

## Follow two paths with one graph

Open `/canvas/workflow` and choose **Maximise**. Enter `Friday release` in the **Start** text box. Leave the branch condition set to `release` and the transform set to **Uppercase**. Choose **Run workflow**.

![The true branch transforms Friday release into FRIDAY RELEASE while the right output is skipped](screenshots/branch.png)

Change only the starting text and run again.

| Start value      | Matching path                       | Result           |
| ---------------- | ----------------------------------- | ---------------- |
| `Friday release` | True, through Transform             | `FRIDAY RELEASE` |
| `Friday draft`   | False, directly to the right output | `Friday draft`   |
| `Friday RELEASE` | True, through Transform             | `FRIDAY RELEASE` |

The condition ignores case. **Skipped** means the incoming route was inactive. When a step fails, inspect the error on that step before retrying.

## Review a quota request

Open `/flow-studio` and choose **Quota Approval (HITL)**. The sample runner prepares a capacity summary and waits for a decision. No infrastructure changes and no real quota is allocated.

1. Choose **Run workflow**. Wait for **Waiting for human decision** and choose **Decide**.
2. In the inspector, change **Requested GPUs** from `16` to `12`. The region is read-only.
3. The reviewer note is a separate field. Change it to **Approved 12 GPUs for eu-central-1.** Check both fields before approving.

![The review form contains the adjusted GPU count and reviewer note](screenshots/review.png)

Choose **Approve quota**. Select **Capacity Sign-Off** and open the **JSON** tab. Look for `approve` and the two edited fields. The **Provision Quota** step completes. **Log Decline** is skipped.

![The completed workflow in dark mode shows the approval route and recorded decision](screenshots/completed.png)

Choose **Back to edit** and start another run. This time enter a reason and select **Decline quota**. The execution log shows which output ran. Expand an event to inspect its data.

## Embed a review

Copy [Review.tsx](examples/Review.tsx) into an app with the [local library installed](graph-editor.md#mount-the-component). It mounts the default editor with in-memory state. For a saved workflow, provide an `onSave` callback through `persistence` and load your stored diagram into `initialDiagram` when you next mount the editor.

To delegate execution to your service, supply a `WorkflowExecutionPort` through the `executionPort` prop.

| Method            | Responsibility                                                               |
| ----------------- | ---------------------------------------------------------------------------- |
| `startRun`        | Accept the definition and input, and return an execution ID                  |
| `subscribeRun`    | Deliver snapshots and events for that ID, and return an unsubscribe function |
| `resolveDecision` | Accept or reject the submitted action and edits for a waiting step           |
| `cancelRun`       | Request cancellation of the identified run                                   |

## Use a model provider

Open **AI workflow** at `/canvas/ai`. **Caption rules** describes how to write a field guide entry. **Field notes** describes a heron fishing at dawn. Replace the observation with your own. The text model sends the new caption to both **Field guide caption** and **Generate Image**. In **Settings**, enter the full chat and image endpoints, compatible model names and any required key. The browser contacts the provider directly, so the endpoint must accept requests from your site. Use sample data and check provider charges before running.

If the graph reports a missing endpoint or model, reopen Settings and check the values for the failing step. If text succeeds but the image fails, check the image endpoint and the selected image dimensions.
