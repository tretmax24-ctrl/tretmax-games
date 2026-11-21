-- TRETMAX GAMES - sample data (0003)
-- Generated from src/data/fixtures by supabase/seed/generate-seed.mjs.
-- This is DEMO SAMPLE DATA, not real player or financial data.

-- Demo-only Auth user. Credentials are documented in docs/setup.md.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
  'demo@tretmax.local', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(),
  now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
) on conflict (id) do nothing;

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values (
  gen_random_uuid(), '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
  '{"sub":"11111111-1111-4111-8111-111111111111","email":"demo@tretmax.local","email_verified":true}'::jsonb,
  'email', now(), now(), now()
) on conflict (provider_id, provider) do nothing;

insert into public.games (id, name, short_name, tagline, description, genre, scope, platforms, player_id_label, icon, formats, gradient, accent, accent_soft, rules, stat_labels) values
  ('codm', 'Call of Duty: Mobile', 'CODM', 'Drop in. Lock on. Outlast.', 'Fast-paced tactical shooters where precision, movement and squad synergy decide everything. From ranked_snipers to battle royale, CODM rewards the disciplined.', 'Battle Royale / FPS', 'both', array['iOS','Android']::text[], 'CODM UID', 'crosshair', array['battle-royale','single-elimination','team-deathmatch']::text[], 'linear-gradient(135deg, #FF5E3A 0%, #FF2E7E 52%, #8B5CF6 100%)', '#FF5E3A', 'rgba(255, 94, 58, 0.16)', array['Custom rooms only','No third-party peripherals','Cross-play enabled','Kill-confirm mandatory']::text[], array['K/D Ratio','Wins','Headshots']::text[]),
  ('pubgm', 'PUBG Mobile', 'PUBGM', 'Survival is the only strategy.', 'Land, loot, survive. PUBG Mobile tests patience, positioning and clutch decision-making across shrinking zones and high-stakes final circles.', 'Battle Royale', 'both', array['iOS','Android']::text[], 'PUBG UID', 'target', array['battle-royale','squad']::text[], 'linear-gradient(135deg, #F5B942 0%, #FF7A29 55%, #FF3D3D 100%)', '#F5B942', 'rgba(245, 185, 66, 0.16)', array['Squads of four','No teaming','Zone closure rules apply','Screenshots required for results']::text[], array['Avg. Placement','Kills','Chicken Dinners']::text[]),
  ('freefire', 'Free Fire', 'FF', 'Ten minutes. One survivor.', 'High-tempo battle royale built for mobile. Fast rotations, aggressive pushes and character abilities make every match aHighlight reel.', 'Battle Royale', 'solo', array['iOS','Android']::text[], 'FF UID', 'flame', array['battle-royale','single-elimination']::text[], 'linear-gradient(135deg, #FF8A00 0%, #FF3D00 55%, #B026FF 100%)', '#FF8A00', 'rgba(255, 138, 0, 0.16)', array['Solo only','Character ability limits apply','No lobby camping','Result proof mandatory']::text[], array['Booyahs','Kills','Survival Time']::text[]),
  ('fc-mobile', 'EA SPORTS FC Mobile', 'FC Mobile', 'The beautiful game, on the pitch.', 'Build your ultimate squad and compete in tactical football showdowns. Skill, chemistry and game intelligence separate champions from the rest.', 'Sports / Football', 'solo', array['iOS','Android']::text[], 'FC UID', 'trophy', array['single-elimination','double-elimination','round-robin']::text[], 'linear-gradient(135deg, #35E0FF 0%, #3B82F6 55%, #8B5CF6 100%)', '#35E0FF', 'rgba(53, 224, 255, 0.16)', array['OVK limit enforced','No formation exploit','Best-of-three series','Fair-play monitoring']::text[], array['Goals','Clean Sheets','Win Rate']::text[]),
  ('efootball', 'eFootball', 'eFootball', 'Control the tempo.', 'A simulation-first football experience where tactical discipline and precise passing unlock victories against the world’s best digital clubs.', 'Sports / Football', 'solo', array['iOS','Android','Console']::text[], 'eFootball ID', 'circle-dot', array['single-elimination','round-robin']::text[], 'linear-gradient(135deg, #00E5C0 0%, #0EA5E9 55%, #6366F1 100%)', '#00E5C0', 'rgba(0, 229, 192, 0.16)', array['Team strength cap','No manual save-scumming','Best-of-three','Replay evidence required']::text[], array['Goals','Possession','Win Rate']::text[]),
  ('8ball', '8 Ball Pool', '8 Ball', 'Precision is everything.', 'The classic cue-sport showdown. Angles, power and composure decide who clears the table and takes the pool.', 'Sports / Cue', 'solo', array['iOS','Android']::text[], 'Pool ID', 'circle', array['single-elimination','double-elimination']::text[], 'linear-gradient(135deg, #C6FF4A 0%, #22C55E 55%, #0F5132 100%)', '#C6FF4A', 'rgba(198, 255, 74, 0.14)', array['Standard 8-ball rules','No hacks or mods','Best-of-five final','Screenshot each frame']::text[], array['Frames Won','Win Rate','Max Break']::text[]),
  ('chess', 'Chess', 'Chess', 'Every move matters.', 'Pure strategy, zero luck. Blitz and rapid formats where preparation, pattern recognition and mental endurance crown the winner.', 'Board / Strategy', 'solo', array['Web','iOS','Android']::text[], 'Chess.com Username', 'crown', array['single-elimination','round-robin','league']::text[], 'linear-gradient(135deg, #8B5CF6 0%, #D4AF37 55%, #F5E6A8 100%)', '#D4AF37', 'rgba(212, 175, 55, 0.16)', array['Blitz 5+0','Fair-play anti-cheat','Best-of-three','Move log submission']::text[], array['Elo Rating','Wins','Draws']::text[]);

insert into public.achievements (id, title, description, icon, rarity) values
  ('a_first', 'First Blood', 'Complete your first tournament', 'swords', 'common'),
  ('a_streak', 'On Fire', 'Win 5 matches in a row', 'flame', 'rare'),
  ('a_champ', 'Champion', 'Win a premium tournament', 'trophy', 'epic'),
  ('a_legend', 'Legendary', 'Reach 5,000 rank points', 'crown', 'legendary');

insert into public.players (id, handle, display_name, avatar_gradient, country, city, joined_at, bio, verified, main_game) values
  ('p_you', 'KampalaKid', 'Brian Mugisha', 'linear-gradient(135deg, #C6FF4A, #35E0FF)', 'Uganda', 'Kampala', '2024-11-02', 'Aggressive entry fragger. Coffee-fuelled. Chasing the next podium. 🇺🇬', true, 'codm'),
  ('p_2', 'NinjaWanjiku', 'Wanjiku Njeri', 'linear-gradient(135deg, #FF5E3A, #FF2E7E)', 'Uganda', 'Nairobi', '2024-08-14', 'Solo queen. Booyah hunter.', true, 'freefire'),
  ('p_3', 'VoidStriker', 'David Okello', 'linear-gradient(135deg, #8B5CF6, #35E0FF)', 'Uganda', 'Kampala', '2025-01-19', 'IGL and shot caller. Zone control specialist.', true, 'pubgm'),
  ('p_4', 'QueenPawn', 'Aisha Nabatο', 'linear-gradient(135deg, #F5B942, #FF3D3D)', 'Uganda', 'Entebbe', '2024-06-30', 'Blitz tactician. Opening book obsessive.', true, 'chess'),
  ('p_5', 'IceCold', 'Moses Bwoge', 'linear-gradient(135deg, #00E5C0, #3B82F6)', 'Uganda', 'Gulu', '2025-02-11', 'Tiki-taka or nothing.', false, 'fc-mobile'),
  ('p_6', 'SniperGirlUG', 'Rebecca Tumusiime', 'linear-gradient(135deg, #D4AF37, #FFF3C4)', 'Uganda', 'Mbarara', '2025-03-08', 'Long-range only. Patience is a weapon.', false, 'codm'),
  ('p_7', 'TheCueMaster', 'Patrick Ssempa', 'linear-gradient(135deg, #FF2E7E, #8B5CF6)', 'Uganda', 'Kampala', '2024-12-21', 'Angle whisperer. Never foul.', true, '8ball'),
  ('p_8', 'GoalMachine', 'Ibrahim Ssebuufu', 'linear-gradient(135deg, #22C55E, #C6FF4A)', 'Uganda', 'Jinja', '2025-04-02', 'Counter-attack enthusiast.', false, 'efootball'),
  ('p_9', 'RaptorUG', 'Emma Achieng', 'linear-gradient(135deg, #C6FF4A, #35E0FF)', 'Uganda', 'Kampala', '2025-05-16', 'Rush or nothing. Full send.', false, 'freefire'),
  ('p_10', 'GrandMasterX', 'Samuel Mutebi', 'linear-gradient(135deg, #FF5E3A, #FF2E7E)', 'Uganda', 'Kampala', '2024-04-09', 'Veteran. Mentor. Still hungry.', true, 'codm'),
  ('p_11', 'KnightMove', 'Grace Nakato', 'linear-gradient(135deg, #8B5CF6, #35E0FF)', 'Uganda', 'Masaka', '2025-06-22', 'Endgame grinder.', false, 'chess'),
  ('p_12', 'AceOfSpades', 'Peter Okoth', 'linear-gradient(135deg, #F5B942, #FF3D3D)', 'Uganda', 'Kisumu', '2025-07-04', 'Clutch king. Final circle regular.', false, 'pubgm');

insert into public.player_stats (player_id, wins, losses, tournaments, earnings, rank_points) values
  ('p_you', 38, 19, 24, 1850000, 5876),
  ('p_2', 52, 21, 31, 3200000, 7936),
  ('p_3', 44, 26, 28, 2450000, 6748),
  ('p_4', 61, 18, 35, 980000, 9268),
  ('p_5', 29, 17, 19, 720000, 4540),
  ('p_6', 33, 22, 21, 1150000, 5112),
  ('p_7', 47, 14, 27, 640000, 7212),
  ('p_8', 26, 20, 17, 510000, 4072),
  ('p_9', 21, 24, 15, 340000, 3308),
  ('p_10', 71, 29, 42, 4100000, 10728),
  ('p_11', 34, 19, 20, 430000, 5256),
  ('p_12', 30, 23, 18, 890000, 4644);

insert into public.player_game_ids (player_id, game_id, identifier) values
  ('p_you', 'codm', 'UID 88120473'),
  ('p_you', 'pubgm', 'UID 55201984'),
  ('p_you', 'chess', 'kampalakid'),
  ('p_2', 'freefire', 'UID 19028374'),
  ('p_3', 'pubgm', 'UID 77419023'),
  ('p_4', 'chess', 'queenpawn'),
  ('p_5', 'fc-mobile', 'UID 33209118'),
  ('p_6', 'codm', 'UID 66019273'),
  ('p_7', '8ball', 'PID 4421900'),
  ('p_8', 'efootball', 'EID 9981203'),
  ('p_9', 'freefire', 'UID 22819003'),
  ('p_10', 'codm', 'UID 11002938'),
  ('p_11', 'chess', 'knightmove'),
  ('p_12', 'pubgm', 'UID 33912087');

insert into public.player_achievements (player_id, achievement_id, unlocked_at) values
  ('p_you', 'a_first', '2025-03-12'),
  ('p_you', 'a_streak', '2025-06-04'),
  ('p_you', 'a_champ', '2025-09-21'),
  ('p_2', 'a_first', '2025-03-12'),
  ('p_2', 'a_streak', '2025-06-04'),
  ('p_2', 'a_champ', '2025-09-21'),
  ('p_2', 'a_legend', null),
  ('p_3', 'a_first', '2025-03-12'),
  ('p_3', 'a_streak', '2025-06-04'),
  ('p_3', 'a_champ', '2025-09-21'),
  ('p_4', 'a_first', '2025-03-12'),
  ('p_4', 'a_streak', '2025-06-04'),
  ('p_4', 'a_champ', '2025-09-21'),
  ('p_4', 'a_legend', null),
  ('p_5', 'a_first', '2025-03-12'),
  ('p_5', 'a_streak', '2025-06-04'),
  ('p_6', 'a_first', '2025-03-12'),
  ('p_6', 'a_streak', '2025-06-04'),
  ('p_6', 'a_champ', '2025-09-21'),
  ('p_7', 'a_first', '2025-03-12'),
  ('p_7', 'a_streak', '2025-06-04'),
  ('p_7', 'a_champ', '2025-09-21'),
  ('p_8', 'a_first', '2025-03-12'),
  ('p_8', 'a_streak', '2025-06-04'),
  ('p_9', 'a_first', '2025-03-12'),
  ('p_10', 'a_first', '2025-03-12'),
  ('p_10', 'a_streak', '2025-06-04'),
  ('p_10', 'a_champ', '2025-09-21'),
  ('p_10', 'a_legend', null),
  ('p_11', 'a_first', '2025-03-12'),
  ('p_11', 'a_streak', '2025-06-04'),
  ('p_12', 'a_first', '2025-03-12'),
  ('p_12', 'a_streak', '2025-06-04');

insert into public.teams (id, name, tag, game_id, captain_id, region, created_at, rank_points, wins, losses, gradient) values
  ('t_phantom', 'Phantom Squad', 'PHNM', 'codm', 'p_you', 'Kampala', '2025-01-12', 7420, 41, 16, 'linear-gradient(135deg, #C6FF4A, #35E0FF)'),
  ('t_vortex', 'Vortex Gaming', 'VRTX', 'codm', 'p_10', 'Gulu', '2024-10-04', 6880, 38, 19, 'linear-gradient(135deg, #FF5E3A, #FF2E7E)'),
  ('t_royals', 'Royal Renegades', 'RG', 'pubgm', 'p_3', 'Entebbe', '2025-02-18', 5210, 29, 22, 'linear-gradient(135deg, #F5B942, #FF3D3D)'),
  ('t_nova', 'Nova Collective', 'NOVA', 'freefire', 'p_2', 'Nairobi', '2025-03-27', 4890, 27, 18, 'linear-gradient(135deg, #FF8A00, #B026FF)'),
  ('t_knights', 'Knight Shift', 'KS', 'chess', 'p_4', 'Kampala', '2025-05-09', 3640, 22, 14, 'linear-gradient(135deg, #8B5CF6, #D4AF37)'),
  ('t_strikers', 'Strikers United', 'STRIKE', 'efootball', 'p_8', 'Jinja', '2025-06-14', 2180, 15, 12, 'linear-gradient(135deg, #00E5C0, #3B82F6)');

insert into public.team_members (team_id, player_id) values
  ('t_phantom', 'p_3'),
  ('t_phantom', 'p_6'),
  ('t_vortex', 'p_6'),
  ('t_vortex', 'p_12'),
  ('t_royals', 'p_12'),
  ('t_royals', 'p_9'),
  ('t_nova', 'p_9'),
  ('t_knights', 'p_11'),
  ('t_strikers', 'p_5');

insert into public.tournaments (id, game_id, title, description, format, scope, entry_type, entry_fee, prize_pool, currency, region, max_participants, registration_deadline, start_date, end_date, status, check_in_required, featured, rules, eligibility, gradient, cover_pattern) values
  ('t_kraken', 'codm', 'Volt Kraken Clash', 'The flagship CODM showdown of the season. Sixty-four of Uganda’s sharpest operators enter the arena — only one squad walks out with the crown.', 'single-elimination', 'solo', 'paid', 15000, 1200000, 'UGX', 'Uganda', 64, '2026-11-22T18:00:00Z', '2026-11-23T10:00:00Z', '2026-11-24T20:00:00Z', 'registering', true, true, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #FF5E3A 0%, #FF2E7E 50%, #8B5CF6 100%)', 'radial'),
  ('t_kampala', 'codm', 'Kampala Open 2026', 'An open bracket for rising talent. Bring your best aim and your coolest head — the road to the pros starts here.', 'double-elimination', 'team', 'free', 0, 450000, 'UGX', 'Kampala', 32, '2026-11-25T18:00:00Z', '2026-11-27T09:00:00Z', '2026-11-29T18:00:00Z', 'registering', false, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #C6FF4A 0%, #35E0FF 100%)', 'grid'),
  ('t_dust', 'pubgm', 'Dust Storm Invitational', 'Twenty-four squads. One shrinking zone. A battle royale gauntlet where positioning beats panic.', 'battle-royale', 'team', 'paid', 20000, 2000000, 'UGX', 'East Africa', 96, '2026-11-14T18:00:00Z', '2026-11-20T12:00:00Z', '2026-11-21T20:00:00Z', 'live', true, true, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #F5B942 0%, #FF7A29 55%, #FF3D3D 100%)', 'radial'),
  ('t_blitz', 'chess', 'Blitz Masters Cup', 'Five minutes. No additions. A rapid-fire chess tournament for the tactically fearless.', 'round-robin', 'solo', 'free', 0, 250000, 'UGX', 'Online', 16, '2026-11-16T18:00:00Z', '2026-11-18T10:00:00Z', '2026-11-18T18:00:00Z', 'live', false, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #8B5CF6 0%, #D4AF37 55%, #F5E6A8 100%)', 'grid'),
  ('t_inferno', 'freefire', 'Inferno Solo Series', 'Ten minutes. Forty players. One Booyah. Pure Free Fire adrenaline.', 'battle-royale', 'solo', 'paid', 8000, 600000, 'UGX', 'Uganda', 48, '2026-11-24T18:00:00Z', '2026-11-26T14:00:00Z', '2026-11-26T20:00:00Z', 'registering', false, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #FF8A00 0%, #FF3D00 55%, #B026FF 100%)', 'radial'),
  ('t_touchline', 'fc-mobile', 'Touchline Tactics Cup', 'Bring your ultimate XI. Tactical discipline is the only currency that matters here.', 'single-elimination', 'solo', 'free', 0, 180000, 'UGX', 'Online', 32, '2026-11-28T18:00:00Z', '2026-11-30T10:00:00Z', '2026-12-01T18:00:00Z', 'registering', false, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #35E0FF 0%, #3B82F6 55%, #8B5CF6 100%)', 'grid'),
  ('t_pitch', 'efootball', 'Pitch Perfect League', 'A season-long round robin for players who prefer simulation over spectacle.', 'league', 'solo', 'free', 0, 150000, 'UGX', 'Online', 12, '2026-11-29T18:00:00Z', '2026-12-02T10:00:00Z', '2026-12-20T18:00:00Z', 'upcoming', false, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #00E5C0 0%, #0EA5E9 55%, #6366F1 100%)', 'grid'),
  ('t_green', '8ball', 'Green Table Championship', 'Best-of-five frames. The cleanest break takes the table.', 'double-elimination', 'solo', 'paid', 5000, 320000, 'UGX', 'Kampala', 16, '2026-11-27T18:00:00Z', '2026-11-29T10:00:00Z', '2026-11-30T18:00:00Z', 'registering', false, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #C6FF4A 0%, #22C55E 55%, #0F5132 100%)', 'radial'),
  ('t_legacy', 'codm', 'Season 2 Championship', 'The inaugural TRETMAX major. A completed chapter in platform history.', 'single-elimination', 'solo', 'paid', 10000, 900000, 'UGX', 'Uganda', 64, '2026-09-10T18:00:00Z', '2026-09-12T10:00:00Z', '2026-09-14T18:00:00Z', 'completed', false, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #FF5E3A 0%, #FF2E7E 50%, #8B5CF6 100%)', 'radial'),
  ('t_checkin', 'pubgm', 'Rift Valley Showdown', 'Squad check-in is open. Confirm your roster before the lobby locks.', 'squad', 'team', 'free', 0, 280000, 'UGX', 'Uganda', 24, '2026-11-18T18:00:00Z', '2026-11-21T10:00:00Z', '2026-11-22T18:00:00Z', 'check-in', true, false, array['Fair play is mandatory','Results must be submitted with evidence','Admins may adjudicate disputes','Late check-ins forfeit the slot']::text[], array['Verified TRETMAX account','Minimum age 13','Correct game ID on profile']::text[], 'linear-gradient(135deg, #F5B942 0%, #FF3D3D 100%)', 'grid');

-- Historical sample rows reflect states that are no longer open.
-- Suspend live enrollment triggers for this bulk load only.
alter table public.tournament_registrations disable trigger trg_enforce_registration;
alter table public.tournament_check_ins disable trigger trg_enforce_check_in;

insert into public.tournament_registrations (tournament_id, player_id) values
  ('t_kraken', 'p_you'),
  ('t_kraken', 'p_6'),
  ('t_kraken', 'p_10'),
  ('t_kampala', 'p_you'),
  ('t_checkin', 'p_you'),
  ('t_checkin', 'p_3');

insert into public.tournament_check_ins (tournament_id, player_id) values
  ('t_kraken', 'p_you');

alter table public.tournament_registrations enable trigger trg_enforce_registration;
alter table public.tournament_check_ins enable trigger trg_enforce_check_in;

insert into public.bracket_matches (id, tournament_id, round, position, a_id, a_label, a_seed, a_score, b_id, b_label, b_seed, b_score, status, scheduled_at) values
  ('m_1_0', 't_legacy', 1, 0, 'grandmasterx', 'GrandMasterX', 1, 2, 'ninjawanjiku', 'NinjaWanjiku', 2, 0, 'completed', '2026-09-12T10:00:00Z'),
  ('m_1_1', 't_legacy', 1, 1, 'voidstriker', 'VoidStriker', 3, 1, 'kampalakid', 'KampalaKid', 4, 1, 'completed', '2026-09-12T10:00:00Z'),
  ('m_1_2', 't_legacy', 1, 2, 'queenpawn', 'QueenPawn', 5, 2, 'snipergirlug', 'SniperGirlUG', 6, 0, 'completed', '2026-09-12T10:00:00Z'),
  ('m_1_3', 't_legacy', 1, 3, 'thecuemaster', 'TheCueMaster', 7, 1, 'raptorug', 'RaptorUG', 8, 1, 'completed', '2026-09-12T10:00:00Z'),
  ('m_2_0', 't_legacy', 2, 0, 'grandmasterx', 'GrandMasterX', 0, 2, 'kampalakid', 'KampalaKid', 0, 0, 'live', '2026-09-13T10:00:00Z'),
  ('m_2_1', 't_legacy', 2, 1, 'queenpawn', 'QueenPawn', 0, 1, 'raptorug', 'RaptorUG', 0, 1, 'completed', '2026-09-13T10:00:00Z'),
  ('m_3_0', 't_legacy', 3, 0, 'grandmasterx', 'GrandMasterX', 0, null, 'raptorug', 'RaptorUG', 0, null, 'scheduled', '2026-09-14T10:00:00Z');

insert into public.standings (tournament_id, rank, participant_id, label, points, wins, losses, prize_amount, prize_currency) values
  ('t_dust', 1, 'phantom-squad', 'Phantom Squad', 98, 14, 3, 800000, 'UGX'),
  ('t_dust', 2, 'royal-renegades', 'Royal Renegades', 87, 12, 5, 500000, 'UGX'),
  ('t_dust', 3, 'vortex-gaming', 'Vortex Gaming', 76, 11, 6, 300000, 'UGX'),
  ('t_dust', 4, 'nova-collective', 'Nova Collective', 64, 9, 8, 200000, 'UGX'),
  ('t_dust', 5, 'raptorug', 'RaptorUG', 51, 7, 10, null, null),
  ('t_dust', 6, 'aceofspades', 'AceOfSpades', 43, 6, 11, null, null),
  ('t_blitz', 1, 'queenpawn', 'QueenPawn', 12, 8, 1, 120000, 'UGX'),
  ('t_blitz', 2, 'knightmove', 'KnightMove', 10, 7, 2, 80000, 'UGX'),
  ('t_blitz', 3, 'kampalakid', 'KampalaKid', 8, 6, 3, 50000, 'UGX'),
  ('t_legacy', 1, 'grandmasterx', 'GrandMasterX', 120, 7, 0, 400000, 'UGX'),
  ('t_legacy', 2, 'ninjawanjiku', 'NinjaWanjiku', 104, 6, 1, 250000, 'UGX'),
  ('t_legacy', 3, 'kampalakid', 'KampalaKid', 91, 5, 2, 150000, 'UGX'),
  ('t_legacy', 4, 'voidstriker', 'VoidStriker', 78, 4, 3, 100000, 'UGX');

insert into public.profiles (user_id, player_id, display_name, email) values
  ('11111111-1111-4111-8111-111111111111', 'p_you', 'Demo Admin', 'demo@tretmax.local');

insert into public.user_roles (user_id, role) values
  ('11111111-1111-4111-8111-111111111111', 'admin');

insert into public.notifications (id, user_id, type, title, body, created_at, read) values
  ('n_1', '11111111-1111-4111-8111-111111111111', 'match', 'Match starting soon', 'Phantom Squad vs Vortex Gaming — Upper Bracket Final in 45 minutes.', '2026-11-20T09:15:00Z', false),
  ('n_2', '11111111-1111-4111-8111-111111111111', 'checkin', 'Check-in closes in 2h', 'Confirm your spot for the Volt Kraken Clash before 18:00.', '2026-11-20T07:40:00Z', false),
  ('n_3', '11111111-1111-4111-8111-111111111111', 'result', 'Result recorded', 'Your 2–1 victory over Nova Collective has been verified.', '2026-11-19T16:20:00Z', false),
  ('n_4', '11111111-1111-4111-8111-111111111111', 'team', 'Team invitation', 'GrandMasterX invited you to join Vortex Gaming.', '2026-11-19T12:05:00Z', true),
  ('n_5', '11111111-1111-4111-8111-111111111111', 'announcement', 'Season 3 is live', 'New ranked formats, fresh rewards and an expanded leaderboard.', '2026-11-18T08:00:00Z', true),
  ('n_6', '11111111-1111-4111-8111-111111111111', 'bracket', 'Bracket updated', 'Round of 8 matchups are now available for Kampala Open.', '2026-11-17T14:30:00Z', true);

insert into public.activity_items (id, type, title, detail, at) values
  ('act_1', 'result', 'Match won 2–1', 'Kraken Clash · Upper Bracket', '2026-11-19T16:20:00Z'),
  ('act_2', 'registration', 'Registered for Kampala Open', 'Call of Duty: Mobile · Solo', '2026-11-17T10:12:00Z'),
  ('act_3', 'rank', 'Ranked up to Master', '3,120 rank points', '2026-11-15T19:44:00Z'),
  ('act_4', 'achievement', 'Unlocked "Champion"', 'Won a premium tournament', '2026-11-12T13:00:00Z');

insert into public.result_submissions (id, tournament_id, match_label, submitted_by, opponent, submitted_score, evidence_note, submitted_at, status, reviewed_at, review_note) values
  ('rs_1', 't_kraken', 'Round of 16 · Match 4', 'KampalaKid', 'SniperGirlUG', '2–1', 'Match room ID 4482 · final scoreboard screenshot attached (sample evidence metadata).', '2026-11-20T18:42:00Z', 'pending', null, null),
  ('rs_2', 't_kampala', 'Upper Bracket · Round 2', 'VoidStriker', 'GrandMasterX', '2–0', 'Two scoreboard captures and room replay reference supplied (sample evidence metadata).', '2026-11-20T17:15:00Z', 'pending', null, null),
  ('rs_3', 't_blitz', 'Round Robin · Game 7', 'QueenPawn', 'KnightMove', '1–0', 'Move log PGN exported from the lobby (sample evidence metadata).', '2026-11-20T15:08:00Z', 'pending', null, null),
  ('rs_4', 't_dust', 'Match 3 · Squad Standings', 'Phantom Squad', 'Royal Renegades', '98–87', 'Survival placements and kill feed summary uploaded (sample evidence metadata).', '2026-11-20T13:26:00Z', 'pending', null, null),
  ('rs_5', 't_inferno', 'Qualifier 2', 'RaptorUG', 'NinjaWanjiku', '1–2', 'Result confirmed by both players.', '2026-11-19T19:44:00Z', 'approved', '2026-11-19T20:02:00Z', 'Evidence consistent with submitted score.'),
  ('rs_6', 't_green', 'Semi-final · Frame 5', 'TheCueMaster', 'IceCold', '3–0', 'Screenshot did not include both player names.', '2026-11-19T16:10:00Z', 'rejected', '2026-11-19T17:00:00Z', 'Resubmission requested with full table view.');

insert into public.disputes (id, tournament_id, opened_by, against, reason, detail, status, created_at, updated_at, resolution_note) values
  ('d_1', 't_kraken', 'SniperGirlUG', 'KampalaKid', 'Score mismatch', 'Opponent submitted 2–1, but my final-screen capture shows 2–2 before the room closed.', 'open', '2026-11-20T19:02:00Z', '2026-11-20T19:02:00Z', null),
  ('d_2', 't_dust', 'Royal Renegades', 'Phantom Squad', 'Zone disputed', 'Requesting review of final circle placement for squad points.', 'open', '2026-11-20T18:20:00Z', '2026-11-20T18:20:00Z', null),
  ('d_3', 't_kampala', 'GrandMasterX', 'VoidStriker', 'Late check-in', 'Opponent joined the lobby four minutes after the posted check-in deadline.', 'in-review', '2026-11-20T14:35:00Z', '2026-11-20T16:12:00Z', null),
  ('d_4', 't_blitz', 'KnightMove', 'QueenPawn', 'Fair-play concern', 'Unusual move accuracy flagged by the sample anti-cheat summary.', 'resolved', '2026-11-19T12:10:00Z', '2026-11-19T18:40:00Z', 'Reviewed move log; no violation found. Sample case closed.');

insert into public.audit_entries (id, at, actor, action, target, detail, tone) values
  ('au_1', '2026-11-20T19:02:00Z', 'System', 'Dispute opened', 'Volt Kraken Clash', 'SniperGirlUG disputed a submitted score.', 'ember'),
  ('au_2', '2026-11-20T18:42:00Z', 'KampalaKid', 'Result submitted', 'Volt Kraken Clash', '2–1 submitted for Round of 16 · Match 4.', 'violet'),
  ('au_3', '2026-11-20T18:07:00Z', 'System', 'Check-in confirmed', 'Rift Valley Showdown', '12 of 24 expected squads checked in.', 'aqua'),
  ('au_4', '2026-11-20T17:15:00Z', 'VoidStriker', 'Result submitted', 'Kampala Open 2026', '2–0 submitted for Upper Bracket · Round 2.', 'violet'),
  ('au_5', '2026-11-20T16:12:00Z', 'Demo Admin', 'Review started', 'Kampala Open 2026', 'Dispute d_3 moved to in-review.', 'volt'),
  ('au_6', '2026-11-19T18:40:00Z', 'Demo Admin', 'Dispute resolved', 'Blitz Masters Cup', 'No violation found in sample move log.', 'volt');
