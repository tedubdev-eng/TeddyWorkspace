import { Router } from 'express';
import { z } from 'zod';
import { settingsUpdateSchema } from '@teddy/shared';
import { query } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { sendOk } from '../../utils/http.js';

const router = Router();
router.use(requireAuth);

router.get('/me', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.sub;
  const result = await query(
    `INSERT INTO public.tw_user_settings (user_id)
     VALUES ($1)
     ON CONFLICT (user_id) DO UPDATE SET user_id = excluded.user_id
     RETURNING theme_mode AS "themeMode", grid_enabled AS "gridEnabled",
               snap_to_grid AS "snapToGrid", show_rulers AS "showRulers",
               autosave_enabled AS "autosaveEnabled", autosave_interval_ms AS "autosaveIntervalMs"`,
    [userId]
  );
  sendOk(res, result.rows[0]);
});

router.patch('/me', validateBody(settingsUpdateSchema), async (req: AuthenticatedRequest, res) => {
  const body = req.body as z.infer<typeof settingsUpdateSchema>;
  const userId = req.user!.sub;

  const result = await query(
    `UPDATE public.tw_user_settings
        SET theme_mode = coalesce($2, theme_mode),
            grid_enabled = coalesce($3, grid_enabled),
            snap_to_grid = coalesce($4, snap_to_grid),
            show_rulers = coalesce($5, show_rulers),
            autosave_enabled = coalesce($6, autosave_enabled),
            autosave_interval_ms = coalesce($7, autosave_interval_ms)
      WHERE user_id = $1
      RETURNING theme_mode AS "themeMode", grid_enabled AS "gridEnabled",
                snap_to_grid AS "snapToGrid", show_rulers AS "showRulers",
                autosave_enabled AS "autosaveEnabled", autosave_interval_ms AS "autosaveIntervalMs"`,
    [
      userId,
      body.themeMode ?? null,
      body.gridEnabled ?? null,
      body.snapToGrid ?? null,
      body.showRulers ?? null,
      body.autosaveEnabled ?? null,
      body.autosaveIntervalMs ?? null,
    ]
  );

  sendOk(res, result.rows[0]);
});

export default router;
