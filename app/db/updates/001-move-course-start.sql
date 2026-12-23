-- Moving a course's first lecture. Weeks count from it (teachingWeek in dates.ts), so every lecture gets
-- its new week and order, and what repeats them follows: the first and last line of the notes, and the
-- places written as "SIG W3 L1". All or nothing. Returns how many lectures were renumbered.
create function move_course_start(p_user uuid, p_course bigint, p_start date) returns integer
language plpgsql as $$
declare
  c courses;
  moves jsonb;
  m record;
  place record;
  step integer;
begin
  select * into c from courses where id = p_course and user_id = p_user for update;
  if not found then raise exception 'no_course'; end if;
  if exists (select 1 from lectures where course_id = c.id and date < p_start) then raise exception 'lecture_before_start'; end if;
  update courses set start_date = p_start where id = c.id;

  with placed as (
    select id, date, week, ord, (date_trunc('week', date)::date - date_trunc('week', p_start)::date) / 7 + 1 as new_week
      from lectures where course_id = c.id
  ), numbered as (
    select *, row_number() over (partition by new_week order by week, ord) as new_ord from placed
  )
  select jsonb_agg(jsonb_build_object('id', id, 'day', to_char(date, 'DD/MM/YYYY'), 'week', week, 'ord', ord, 'new_week', new_week, 'new_ord', new_ord))
    into moves from numbered where exists (select 1 from placed where new_week <> week) and (new_week, new_ord) <> (week, ord);
  if moves is null then return 0; end if;

  -- First out of the way, then into place: two lectures can swap numbers.
  update lectures l set ord = -x.id::integer from jsonb_to_recordset(moves) as x(id bigint) where l.id = x.id;
  update lectures l set week = x.new_week, ord = x.new_ord, updated_at = now(),
      notes_md = replace(l.notes_md, format('week#%s,%s %s', x.week, x.ord, x.day), format('week#%s,%s %s', x.new_week, x.new_ord, x.day)),
      notes_original = replace(l.notes_original, format('week#%s,%s %s', x.week, x.ord, x.day), format('week#%s,%s %s', x.new_week, x.new_ord, x.day))
    from jsonb_to_recordset(moves) as x(id bigint, day text, week integer, ord integer, new_week integer, new_ord integer) where l.id = x.id;

  for step in 1..2 loop
    for m in select * from jsonb_to_recordset(moves) as x(id bigint, week integer, ord integer, new_week integer, new_ord integer) loop
      for place in select * from (values ('flashcards', 'ref', 'text'), ('questions', 'ref', 'text'), ('exam_packs', 'topics', 'jsonb'),
                                         ('oral_sessions', 'questions', 'jsonb')) v(tab, col, kind) loop
        execute format('update %1$I set %2$I = regexp_replace(%2$I::text, $1, $2, ''g'')::%3$s where course_id = $3 and %2$I::text ~ $1', place.tab, place.col, place.kind)
          using case step when 1 then format('\m%s W%s L%s(?![0-9])', c.code, m.week, m.ord) else format('\m%s W@%s@', c.code, m.id) end,
                case step when 1 then format('%s W@%s@', c.code, m.id) else format('%s W%s L%s', c.code, m.new_week, m.new_ord) end,
                c.id;
      end loop;
    end loop;
  end loop;
  return jsonb_array_length(moves);
end $$;
grant execute on function move_course_start(uuid, bigint, date) to lode;
