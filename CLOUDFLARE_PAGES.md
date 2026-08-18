# Connecting to Cloudflare Pages

Your application is fully prepared and configured for seamless deployment to **Cloudflare Pages**, featuring a fully bundled single-file production output in the `dist/` directory via `vite-plugin-singlefile`.

## Method 1: Git Integration (Recommended & Easiest)
1. Push your repository to **GitHub**, **GitLab**, or **Bitbucket**.
2. Log in to your [Cloudflare Dashboard](https://dash.cloudflare.com/) and navigate to **Workers & Pages** -> **Pages** -> **Create application** -> **Connect to Git**.
3. Select your repository.
4. Configure the build settings:
   - **Production branch**: `main` (or `master`)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
5. Click **Save and Deploy**. Cloudflare Pages will automatically build and publish your school management software globally with free SSL and custom domain support!

---

## Method 2: Deploy via Wrangler CLI
If you have Wrangler CLI installed locally:
1. Log in to your Cloudflare account:
   ```bash
   npx wrangler login
   ```
2. Run the build and deploy commands:
   ```bash
   npm run build
   npx wrangler pages deploy dist --project-name=st-augustine-school-management
   ```
