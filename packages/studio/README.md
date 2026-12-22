# @simway/spica-studio

Reusable React UI for the Spica Open ADM Studio.

```tsx
import "@simway/spica-studio/styles.css";
import { SpicaStudio } from "@simway/spica-studio";

<SpicaStudio
  initialModel={model}
  onModelChange={setModel}
  shareUrl={window.location.href}
  diagnostics
/>
```

Publishing builds with `NODE_ENV=production` and checks the bundle for JSX
development runtime calls. Regular builds retain the caller's environment.
