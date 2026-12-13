alter table public.profiles add column onboarding_deferred boolean not null default false;

create or replace function public.save_profile(p_base jsonb,p_fitness jsonb,p_nutrition jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare uid uuid := auth.uid(); b public.profiles; f public.user_fitness_preferences; n public.user_nutrition_preferences;
begin
 if uid is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into b from public.profiles where user_id=uid for update;
 if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
 b := jsonb_populate_record(b,p_base); f := jsonb_populate_record((select x from public.user_fitness_preferences x where x.user_id=uid),p_fitness); n := jsonb_populate_record((select x from public.user_nutrition_preferences x where x.user_id=uid),p_nutrition);
 update public.profiles set display_name=b.display_name,units=b.units,time_zone=b.time_zone,language=b.language,height_cm=b.height_cm,weight_kg=b.weight_kg,age=b.age,onboarding_step=b.onboarding_step,onboarding_complete=b.onboarding_complete,onboarding_deferred=b.onboarding_deferred where user_id=uid;
 update public.user_fitness_preferences set experience=f.experience,goals=f.goals,equipment=f.equipment,environment=f.environment,training_days=f.training_days,session_minutes=f.session_minutes,target_muscles=f.target_muscles where user_id=uid;
 update public.user_nutrition_preferences set dietary_pattern=n.dietary_pattern,cuisines=n.cuisines,dislikes=n.dislikes,allergies=n.allergies,allergy_notes=n.allergy_notes,weekly_budget=n.weekly_budget,budget_currency=n.budget_currency,meals_per_day=n.meals_per_day where user_id=uid;
end $$;
