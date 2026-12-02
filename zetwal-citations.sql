-- Zetwal · Citations Edu (déjà appliqué sur Supabase ; ce fichier garde l'historique)
-- Jour de citation : change à 8 h, heure de Gonaïves (America/Port-au-Prince).
create table if not exists public.edu_quotes(
  id serial primary key, author text not null, work text, ref text, fr text not null, en text,
  school text default 'stoic', verified boolean default false, source_note text,
  active boolean default true, sort integer default 0, created_at timestamptz default now());
create table if not exists public.edu_quote_daily(
  day date primary key, quote_id integer references public.edu_quotes(id), set_by text default 'auto', set_at timestamptz default now());
alter table public.edu_quotes enable row level security;
alter table public.edu_quote_daily enable row level security;  -- accès uniquement via les fonctions SECURITY DEFINER

create or replace function public.z_edu_day(p_ts timestamptz default now()) returns date language sql immutable set search_path=public as
$$ select ((p_ts at time zone 'America/Port-au-Prince') - interval '8 hours')::date $$;

create or replace function public.z_edu_qjson(q public.edu_quotes) returns jsonb language sql immutable set search_path=public as
$$ select jsonb_build_object('id',q.id,'author',q.author,'work',q.work,'ref',q.ref,'fr',q.fr,'en',q.en,'school',q.school,'verified',q.verified,'note',q.source_note) $$;

create or replace function public.edu_quote_today() returns jsonb language plpgsql security definer set search_path=public as $$
declare d date := public.z_edu_day(); q public.edu_quotes;
begin
  select eq.* into q from public.edu_quote_daily x join public.edu_quotes eq on eq.id=x.quote_id where x.day=d and eq.active;
  if not found then
    select eq.* into q from public.edu_quotes eq where eq.active
      order by coalesce((select max(x.day) from public.edu_quote_daily x where x.quote_id=eq.id), date '1900-01-01'), eq.sort, eq.id limit 1;
    if q.id is null then return null; end if;
    insert into public.edu_quote_daily(day,quote_id,set_by) values (d,q.id,'auto')
      on conflict (day) do update set quote_id=excluded.quote_id, set_by='auto', set_at=now();
  end if;
  return public.z_edu_qjson(q) || jsonb_build_object('day',d,'next_at',(((d+1)::timestamp + time '08:00') at time zone 'America/Port-au-Prince'));
end $$;

create or replace function public.edu_quote_history(p_limit integer default 30) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(public.z_edu_qjson(eq) || jsonb_build_object('day',x.day) order by x.day desc),'[]'::jsonb)
  from (select * from public.edu_quote_daily where day < public.z_edu_day() order by day desc limit least(greatest(p_limit,1),120)) x
  join public.edu_quotes eq on eq.id=x.quote_id and eq.active $$;

create or replace function public.edu_quote_admin_list() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'denied'; end if;
  return jsonb_build_object('today', public.z_edu_day(),
    'quotes', coalesce((select jsonb_agg(public.z_edu_qjson(q) || jsonb_build_object('active',q.active,'sort',q.sort) order by q.sort,q.id) from public.edu_quotes q),'[]'::jsonb),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'quote_id',x.quote_id,'set_by',x.set_by) order by x.day) from public.edu_quote_daily x where x.day >= public.z_edu_day() - 7),'[]'::jsonb));
end $$;

create or replace function public.edu_quote_admin_save(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.edu_quotes; v_id int := nullif(p->>'id','')::int;
begin
  if not public.is_admin() then raise exception 'denied'; end if;
  if coalesce(trim(p->>'author'),'')='' or coalesce(trim(p->>'fr'),'')='' then raise exception 'author_fr_required'; end if;
  if v_id is null then
    insert into public.edu_quotes(author,work,ref,fr,en,school,verified,source_note,active,sort)
    values (trim(p->>'author'), nullif(trim(p->>'work'),''), nullif(trim(p->>'ref'),''), trim(p->>'fr'), nullif(trim(p->>'en'),''),
      coalesce(nullif(p->>'school',''),'stoic'), coalesce((p->>'verified')::boolean,false), nullif(trim(p->>'note'),''), coalesce((p->>'active')::boolean,true),
      coalesce((select max(sort)+1 from public.edu_quotes),1)) returning * into r;
  else
    update public.edu_quotes set author=trim(p->>'author'), work=nullif(trim(p->>'work'),''), ref=nullif(trim(p->>'ref'),''), fr=trim(p->>'fr'),
      en=nullif(trim(p->>'en'),''), school=coalesce(nullif(p->>'school',''),school), verified=coalesce((p->>'verified')::boolean,verified),
      source_note=nullif(trim(p->>'note'),''), active=coalesce((p->>'active')::boolean,active) where id=v_id returning * into r;
  end if;
  return public.z_edu_qjson(r);
end $$;

create or replace function public.edu_quote_admin_set_day(p_day date, p_quote integer) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'denied'; end if;
  if p_day < public.z_edu_day() then raise exception 'past_day'; end if;
  if p_quote is null then delete from public.edu_quote_daily where day=p_day;
  else
    if not exists (select 1 from public.edu_quotes where id=p_quote and active) then raise exception 'unknown_quote'; end if;
    insert into public.edu_quote_daily(day,quote_id,set_by) values (p_day,p_quote,'admin')
      on conflict (day) do update set quote_id=excluded.quote_id, set_by='admin', set_at=now();
  end if;
  return jsonb_build_object('ok',true,'day',p_day);
end $$;

grant execute on function public.edu_quote_today(), public.edu_quote_history(integer) to anon, authenticated;
grant execute on function public.edu_quote_admin_list(), public.edu_quote_admin_save(jsonb), public.edu_quote_admin_set_day(date,integer) to authenticated;

-- Graines (98 citations stoïciennes, textes anglais vérifiés sur Standard Ebooks)
insert into public.edu_quotes(author,work,ref,fr,en,sort,school,verified,source_note) select v.a,v.w,v.r,v.f,v.e,v.s,'stoic',true,'Texte anglais vérifié mot à mot sur la traduction du domaine public (Long, Gummere, Stewart) ; traduction française Zetwal.' from (values
($z$Épictète$z$,$z$Manuel$z$,$z$ch. I$z$,$z$Parmi les choses, les unes dépendent de nous, les autres n'en dépendent pas.$z$,$z$Of things some are in our power, and others are not.$z$,1),
($z$Sénèque$z$,$z$Consolation à Marcia$z$,$z$ch. XXII$z$,$z$Toutes les affaires humaines sont fugitives et périssables, et nulle part de notre vie n'est aussi fragile et exposée aux accidents que celle dont nous jouissons le plus.$z$,$z$All human affairs are evanescent and perishable, nor is any part of our life so frail and liable to accident as that which we especially enjoy.$z$,2),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 98$z$,$z$Il souffre plus qu'il n'est nécessaire, celui qui souffre avant qu'il ne le soit.$z$,$z$He suffers more than is necessary, who suffers before it is necessary.$z$,3),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XIX$z$,$z$Tu peux être invincible si tu n'entres dans aucun combat dont la victoire ne dépend pas de toi.$z$,$z$You can be invincible, if you enter into no contest in which it is not in your power to conquer.$z$,4),
($z$Sénèque$z$,$z$De la brièveté de la vie$z$,$z$ch. II$z$,$z$La vie est assez longue, si l'on sait l'employer.$z$,$z$Life is long enough, if you know how to use it.$z$,5),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre X$z$,$z$Cesse de discourir sur ce que doit être l'homme de bien : sois-le.$z$,$z$No longer talk at all about the kind of man that a good man ought to be, but be such.$z$,6),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre IV$z$,$z$La plus grande partie de ce que nous disons et faisons n'étant pas nécessaire, qui la retranche aura plus de loisir et moins de tracas.$z$,$z$For the greatest part of what we say and do being unnecessary, if a man takes this away, he will have more leisure and less uneasiness.$z$,7),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XXX$z$,$z$Nul autre ne te fera de tort si tu ne le veux pas : tu seras lésé seulement lorsque tu penseras l'être.$z$,$z$For another will not damage you, unless you choose: but you will be damaged then when you shall think that you are damaged.$z$,8),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre II$z$,$z$Ce qui ne rend pas un homme pire, comment pourrait-il rendre sa vie pire ?$z$,$z$Now that which does not make a man worse, how can it make a man’s life worse?$z$,9),
($z$Sénèque$z$,$z$De la colère$z$,$z$livre I$z$,$z$Nous n'avons pas besoin d'armes extérieures : la nature nous a suffisamment équipés en nous donnant la raison.$z$,$z$We have no need of external weapons, nature has equipped us sufficiently by giving us reason.$z$,10),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XI$z$,$z$Ne dis jamais d'une chose : « je l'ai perdue », mais « je l'ai rendue ».$z$,$z$Never say about anything, I have lost it, but say I have restored it.$z$,11),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre IV$z$,$z$Tout n'est que pour un jour, et ce qui se souvient, et ce dont on se souvient.$z$,$z$Everything is only for a day, both that which remembers and that which is remembered.$z$,12),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 9$z$,$z$Si tu veux être aimé, aime.$z$,$z$If you would be loved, love.$z$,13),
($z$Sénèque$z$,$z$De la providence$z$,$z$ch. II$z$,$z$Dieu a une âme de père pour les hommes de bien, et il les aime d'un amour viril.$z$,$z$God bears a fatherly mind towards good men, and loves them in a manly spirit.$z$,14),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XLII$z$,$z$Quand quelqu'un te traite mal ou dit du mal de toi, souviens-toi qu'il le fait parce qu'il pense que c'est son devoir.$z$,$z$When any person treats you ill or speaks ill of you, remember that he does this or says this because he thinks that it is his duty.$z$,15),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 108$z$,$z$Plus l'esprit reçoit, plus il s'élargit.$z$,$z$For the more the mind receives, the more does it expand.$z$,16),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 15$z$,$z$Sans la philosophie, l'esprit est malade, et le corps aussi, si puissant soit-il : il n'est fort que comme celui d'un fou.$z$,$z$Without philosophy the mind is sickly, and the body, too, though it may be very powerful, is strong only as that of a madman or a lunatic is strong.$z$,17),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre V$z$,$z$Tu peux passer ta vie dans un cours égal de bonheur, si tu sais suivre le bon chemin, penser et agir comme il faut.$z$,$z$Thou canst pass thy life in an equable flow of happiness, if thou canst go by the right way, and think and act in the right way.$z$,18),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 1$z$,$z$Pendant que nous remettons à plus tard, la vie file.$z$,$z$While we are postponing, life speeds by.$z$,19),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre II$z$,$z$Souviens-toi que tout est opinion.$z$,$z$Remember that all is opinion.$z$,20),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre IX$z$,$z$Toutes choses sont les mêmes : familières par l'expérience, éphémères dans le temps, sans valeur par la matière.$z$,$z$All things are the same, familiar in experience, and ephemeral in time, and worthless in the matter.$z$,21),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 110$z$,$z$C'est nous-mêmes qui étendons ces deux limites, en les allongeant par nos espoirs et par nos craintes.$z$,$z$It is we ourselves that extend both these limits, lengthening them by our hopes and by our fears.$z$,22),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre V$z$,$z$Telles sont tes pensées habituelles, tel sera le caractère de ton esprit ; car l'âme prend la couleur de ses pensées.$z$,$z$Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts.$z$,23),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VI$z$,$z$La meilleure façon de te venger, c'est de ne pas devenir semblable à celui qui a mal agi.$z$,$z$The best way of avenging thyself is not to become like the wrong doer.$z$,24),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 78$z$,$z$Si la douleur peut être vaincue par un sourire, ne le sera-t-elle pas par la raison ?$z$,$z$If pain can be conquered by a smile, will it not be conquered by reason?$z$,25),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre II$z$,$z$Donne-toi le temps d'apprendre quelque chose de nouveau et de bon, et cesse d'être emporté de tous côtés.$z$,$z$Give thyself time to learn something new and good, and cease to be whirled around.$z$,26),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 2$z$,$z$Le premier signe, selon moi, d'un esprit bien réglé, c'est la capacité de demeurer en place et de s'attarder en sa propre compagnie.$z$,$z$The primary indication, to my thinking, of a well-ordered mind is a man’s ability to remain in one place and linger in his own company.$z$,27),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 7$z$,$z$Fréquente ceux qui feront de toi un homme meilleur.$z$,$z$Associate with those who will make a better man of you.$z$,28),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XLVIII$z$,$z$Voici la condition et le caractère du philosophe : il n'attend tout avantage et tout dommage que de lui-même.$z$,$z$The condition and characteristic of a philosopher is this: he expects all advantage and all harm from himself.$z$,29),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 94$z$,$z$Ne crois jamais qu'un homme puisse devenir heureux par le malheur d'un autre.$z$,$z$You need never believe that a man can become happy through the unhappiness of another.$z$,30),
($z$Sénèque$z$,$z$De la vie heureuse$z$,$z$ch. XXVI$z$,$z$Les richesses sont esclaves chez le sage, mais maîtresses chez le sot.$z$,$z$Riches are slaves in the house of a wise man, but masters in that of a fool.$z$,31),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre V$z$,$z$Quelle honte que l'ignorance et la vanité soient plus fortes que la sagesse !$z$,$z$It is a shame then that ignorance and conceit should be stronger than wisdom.$z$,32),
($z$Sénèque$z$,$z$De la providence$z$,$z$ch. IV$z$,$z$N'est-il pas préférable, avec la vertu à ses côtés, d'endurer un malheur continuel plutôt que d'éclater sous un excès sans fin de bonnes choses ?$z$,$z$Is it not better, with virtue by one’s side, to endure continual misfortune, than to burst with an endless surfeit of good things?$z$,33),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 2$z$,$z$Être partout, c'est n'être nulle part.$z$,$z$Everywhere means nowhere.$z$,34),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre IV$z$,$z$L'univers est transformation ; la vie est opinion.$z$,$z$The universe is transformation: life is opinion.$z$,35),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. V$z$,$z$Ce ne sont pas les choses qui troublent les hommes, mais les opinions qu'ils ont des choses.$z$,$z$Men are disturbed not by the things which happen, but by the opinions about the things.$z$,36),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 124$z$,$z$C'est un esprit libre, un esprit droit, qui soumet les autres choses à lui-même et lui-même à rien.$z$,$z$It is a free mind, an upright mind, subjecting other things to itself and itself to nothing.$z$,37),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. IX$z$,$z$La maladie est une entrave pour le corps, mais pas pour la volonté, à moins que la volonté ne le choisisse.$z$,$z$Disease is an impediment to the body, but not to the will, unless the will itself chooses.$z$,38),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 104$z$,$z$Telle chose qui terrifie dans la nuit n'est plus que risible au grand jour.$z$,$z$Many a sight that is held a terror in the nighttime, is turned to ridicule by day.$z$,39),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XLIV$z$,$z$Mais tu n'es ni ta richesse, ni ton discours.$z$,$z$But you are neither possession nor speech.$z$,40),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 24$z$,$z$Nous atteignons la mort en cet instant, mais nous sommes en chemin depuis longtemps.$z$,$z$We reach death at that moment, but we have been a long time on the way.$z$,41),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 76$z$,$z$Aussi longtemps que tu vis, continue d'apprendre à vivre.$z$,$z$As long as you live, keep learning how to live.$z$,42),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XXI$z$,$z$Aie chaque jour sous les yeux la mort, l'exil et tout ce qui paraît terrible.$z$,$z$Let death and exile and every other thing which appears dreadful be daily before your eyes.$z$,43),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VI$z$,$z$Mourir est aussi l'un des actes de la vie : il suffit d'y bien faire, encore, ce que l'on a entre les mains.$z$,$z$For it is one of the acts of life, this act by which we die: it is sufficient then in this act also to do well what we have in hand.$z$,44),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XX$z$,$z$Car si tu gagnes du temps et du délai, tu te rendras plus facilement maître de toi.$z$,$z$For if you once gain time and delay, you will more easily master yourself.$z$,45),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 35$z$,$z$Efforce-toi de te perfectionner, ne serait-ce que pour apprendre à aimer.$z$,$z$Try to perfect yourself, if for no other reason, in order that you may learn how to love.$z$,46),
($z$Sénèque$z$,$z$De la colère$z$,$z$livre II$z$,$z$Le chemin de la vertu n'est pas non plus escarpé et rude, comme certains le pensent : on peut l'atteindre en terrain plat.$z$,$z$Nor is the path to virtue steep and rough, as some think it to be: it may be reached on level ground.$z$,47),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre V$z$,$z$Il n'arrive à aucun homme rien qu'il ne soit, par nature, fait pour supporter.$z$,$z$Nothing happens to any man which he is not formed by nature to bear.$z$,48),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 78$z$,$z$À quoi bon repasser les souffrances passées et être malheureux, uniquement parce que l'on a déjà été malheureux ?$z$,$z$What benefit is there in reviewing past sufferings, and in being unhappy, just because once you were unhappy?$z$,49),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 120$z$,$z$La plus grande preuve d'un esprit mauvais, c'est l'instabilité et l'hésitation continuelle entre l'apparence de la vertu et l'amour du vice.$z$,$z$The greatest proof of an evil mind is unsteadiness, and continued wavering between pretence of virtue and love of vice.$z$,50),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre IV$z$,$z$Sois comme le promontoire contre lequel les vagues se brisent sans cesse : il reste debout et apaise la fureur de l'eau autour de lui.$z$,$z$Be like the promontory against which the waves continually break, but it stands firm and tames the fury of the water around it.$z$,51),
($z$Sénèque$z$,$z$De la vie heureuse$z$,$z$ch. XVI$z$,$z$Le vrai bonheur consiste donc dans la vertu.$z$,$z$True happiness, therefore, consists in virtue.$z$,52),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XLVI$z$,$z$Ne montre pas tes théories aux non-initiés : montre les actes qui en résultent.$z$,$z$Do you also show not your theorems to the uninstructed, but show the acts which come from their digestion.$z$,53),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre IV$z$,$z$Tu es une petite âme qui porte un cadavre, disait Épictète.$z$,$z$Thou art a little soul bearing about a corpse, as Epictetus used to say.$z$,54),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 85$z$,$z$Mais comment être heureux quand on est encore capable — ou plutôt contraint — de désirer autre chose ?$z$,$z$But how can one be happy who is still able, or rather who is still bound, to crave something else?$z$,55),
($z$Sénèque$z$,$z$De la tranquillité de l'âme$z$,$z$ch. XI$z$,$z$Sache donc que toute condition est passagère, et que ce qui est arrivé un jour à quelqu'un peut aussi t'arriver.$z$,$z$Know then that every station of life is transitory, and that what has ever happened to anybody may happen to you also.$z$,56),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. LI$z$,$z$Mais toi, même si tu n'es pas encore un Socrate, tu dois vivre comme quelqu'un qui veut le devenir.$z$,$z$But you, though you are not yet a Socrates, ought to live as one who wishes to be a Socrates.$z$,57),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 39$z$,$z$C'est le propre d'une grande âme de dédaigner les grandeurs et de préférer ce qui est ordinaire à ce qui est trop grand.$z$,$z$It is the quality of a great soul to scorn great things and to prefer that which is ordinary rather than that which is too great.$z$,58),
($z$Sénèque$z$,$z$De la brièveté de la vie$z$,$z$ch. I$z$,$z$Le temps qui nous est donné n'est pas très court : c'est nous qui en perdons beaucoup.$z$,$z$We do not have a very short time assigned to us, but we lose a great deal of it.$z$,59),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VIII$z$,$z$Reçois la richesse et la prospérité sans arrogance, et sois prêt à les laisser partir.$z$,$z$Receive wealth or prosperity without arrogance; and be ready to let it go.$z$,60),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre X$z$,$z$Court est le peu de vie qui te reste.$z$,$z$Short is the little which remains to thee of life.$z$,61),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XLIII$z$,$z$Toute chose a deux anses : l'une par laquelle on peut la porter, l'autre par laquelle on ne le peut pas.$z$,$z$Everything has two handles, the one by which it may be borne, the other by which it may not.$z$,62),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VII$z$,$z$Que les choses à venir ne te troublent pas : tu y arriveras, s'il le faut, avec la même raison que tu emploies aujourd'hui pour les choses présentes.$z$,$z$Let not future things disturb thee, for thou wilt come to them, if it shall be necessary, having with thee the same reason which now thou usest for present things.$z$,63),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 74$z$,$z$L'amour de la raison t'armera contre les plus grandes épreuves.$z$,$z$The love of reason will arm you against the greatest hardships.$z$,64),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VI$z$,$z$Habitue-toi à écouter attentivement ce que dit autrui et, autant que possible, mets-toi dans l'esprit de celui qui parle.$z$,$z$Accustom thyself to attend carefully to what is said by another, and as much as it is possible, be in the speaker’s mind.$z$,65),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 74$z$,$z$Ce qui suffit est abondant aux yeux de la vertu.$z$,$z$Whatever is enough is abundant in the eyes of virtue.$z$,66),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VII$z$,$z$N'aie pas honte d'être aidé : ton affaire est de faire ton devoir, comme un soldat à l'assaut d'une muraille.$z$,$z$Be not ashamed to be helped; for it is thy business to do thy duty like a soldier in the assault on a town.$z$,67),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 104$z$,$z$Deuxièmement, nous devons mépriser la richesse : la richesse est le diplôme de l'esclavage.$z$,$z$Second, we must spurn wealth: wealth is the diploma of slavery.$z$,68),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 61$z$,$z$Avoir assez vécu ne dépend ni de nos années ni de nos jours, mais de notre esprit.$z$,$z$To have lived long enough depends neither upon our years nor upon our days, but upon our minds.$z$,69),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XXXIII$z$,$z$Fixe-toi tout de suite un caractère et une forme de conduite que tu observeras aussi bien seul qu'en compagnie des hommes.$z$,$z$Immediately prescribe some character and some form to yourself, which you shall observe both when you are alone and when you meet with men.$z$,70),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 93$z$,$z$De même qu'un homme de petite taille peut être un homme parfait, une vie de courte durée peut être une vie parfaite.$z$,$z$Just as one of small stature can be a perfect man, so a life of small compass can be a perfect life.$z$,71),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 13$z$,$z$Nous souffrons plus souvent en imagination que dans la réalité.$z$,$z$We suffer more often in imagination than in reality.$z$,72),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XVII$z$,$z$Ton devoir est de bien jouer le rôle qui t'est donné ; mais le choisir appartient à un autre.$z$,$z$For this is your duty, to act well the part that is given to you; but to select the part, belongs to another.$z$,73),
($z$Sénèque$z$,$z$De la colère$z$,$z$livre II$z$,$z$Le plus grand remède à la colère, c'est le délai.$z$,$z$The greatest remedy for anger is delay.$z$,74),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 69$z$,$z$Peu importe que la mort vienne à nous ou que nous allions à elle.$z$,$z$There is no difference whether death comes to us, or whether we go to death.$z$,75),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre XII$z$,$z$Si ce n'est pas juste, ne le fais pas ; si ce n'est pas vrai, ne le dis pas.$z$,$z$If it is not right, do not do it: if it is not true, do not say it.$z$,76),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 108$z$,$z$Le temps roule vite en avant, et nous roule avec lui.$z$,$z$Time rolls swiftly ahead, and rolls us with it.$z$,77),
($z$Sénèque$z$,$z$De la providence$z$,$z$ch. III$z$,$z$Un gladiateur juge honteux d'être opposé à plus faible que lui, et sait que vaincre sans danger, c'est vaincre sans gloire.$z$,$z$A gladiator deems it a disgrace to be matched with an inferior, and knows that to win without danger is to win without glory.$z$,78),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XX$z$,$z$Souviens-toi que ce n'est pas celui qui t'injurie ou te frappe qui t'outrage, mais l'opinion que tu as de ces actes comme outrageants.$z$,$z$Remember that it is not he who reviles you or strikes you, who insults you, but it is your opinion about these things as being insulting.$z$,79),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VI$z$,$z$Ce qui n'est pas bon pour l'essaim n'est pas bon non plus pour l'abeille.$z$,$z$That which is not good for the swarm, neither is it good for the bee.$z$,80),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XIII$z$,$z$Si tu veux progresser, accepte de passer pour dépourvu de sens et pour sot en ce qui concerne les choses extérieures.$z$,$z$If you would improve, submit to be considered without sense and foolish with respect to externals.$z$,81),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre IV$z$,$z$Tu dois tirer profit du présent avec l'aide de la raison et de la justice.$z$,$z$Thou must turn to profit the present by the aid of reason and justice.$z$,82),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 104$z$,$z$Si tu es sage, mêle ces deux éléments : n'espère pas sans désespérer, ni ne désespère sans espérer.$z$,$z$If you are wise, mingle these two elements: do not hope without despair, or despair without hope.$z$,83),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VI$z$,$z$Si quelqu'un peut me convaincre et me montrer que je ne pense ou n'agis pas bien, je changerai volontiers ; car je cherche la vérité, qui n'a jamais fait de tort à personne.$z$,$z$If any man is able to convince me and show me that I do not think or act right, I will gladly change; for I seek the truth by which no man was ever injured.$z$,84),
($z$Sénèque$z$,$z$Consolation à Marcia$z$,$z$ch. XIX$z$,$z$La mort est une délivrance et la fin de toutes les peines : nos souffrances ne vont pas au-delà ; elle nous rend au repos paisible où nous étions avant de naître.$z$,$z$Death is a release from and an end of all pains: beyond it our sufferings cannot extend: it restores us to the peaceful rest in which we lay before we were born.$z$,85),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 4$z$,$z$C'est pour le superflu que les hommes suent.$z$,$z$It is the superfluous things for which men sweat.$z$,86),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XIV$z$,$z$Que celui qui veut être libre ne désire ni n'évite rien de ce qui dépend d'autrui.$z$,$z$Whoever then wishes to be free, let him neither wish for anything nor avoid anything which depends on others.$z$,87),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 48$z$,$z$Nul ne peut vivre heureux s'il ne regarde que lui-même et ramène tout à son utilité propre ; il faut vivre pour son prochain, si l'on veut vivre pour soi.$z$,$z$No one can live happily who has regard to himself alone and transforms everything into a question of his own utility; you must live for your neighbour, if you would live for yourself.$z$,88),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. XXXV$z$,$z$Si ce n'est pas juste, évite de le faire ; mais si c'est juste, pourquoi craindre ceux qui te blâmeront à tort ?$z$,$z$For if it is not right to do it, avoid doing the thing; but if it is right, why are you afraid of those who shall find fault wrongly?$z$,89),
($z$Sénèque$z$,$z$De la tranquillité de l'âme$z$,$z$ch. XI$z$,$z$Nous mourons souvent parce que nous avons peur de la mort.$z$,$z$We often die because we are afraid of death.$z$,90),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 2$z$,$z$Ce n'est pas celui qui a trop peu qui est pauvre, mais celui qui désire davantage.$z$,$z$It is not the man who has too little, but the man who craves more, that is poor.$z$,91),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VII$z$,$z$Il n'y a rien de nouveau : toutes choses sont à la fois familières et éphémères.$z$,$z$There is nothing new: all things are both familiar and short-lived.$z$,92),
($z$Sénèque$z$,$z$De la colère$z$,$z$livre I$z$,$z$D'ailleurs, à quoi sert la colère, quand la raison permet d'atteindre le même but ?$z$,$z$Moreover, of what use is anger, when the same end can be arrived at by reason?$z$,93),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. II$z$,$z$Mais si tu cherches à éviter la maladie, la mort ou la pauvreté, tu seras malheureux.$z$,$z$But if you attempt to avoid disease or death or poverty, you will be unhappy.$z$,94),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VIII$z$,$z$Si une chose extérieure te fait souffrir, ce n'est pas elle qui te trouble, mais le jugement que tu portes sur elle.$z$,$z$If thou art pained by any external thing, it is not this thing that disturbs thee, but thy own judgement about it.$z$,95),
($z$Sénèque$z$,$z$Lettres à Lucilius$z$,$z$lettre 14$z$,$z$Nous devons nous conduire non comme si nous devions vivre pour le corps, mais comme si nous ne pouvions pas vivre sans lui.$z$,$z$We should conduct ourselves not as if we ought to live for the body, but as if we could not live without it.$z$,96),
($z$Épictète$z$,$z$Manuel$z$,$z$ch. VIII$z$,$z$Ne cherche pas à ce que les événements arrivent comme tu le veux ; veuille plutôt que les choses arrivent comme elles arrivent, et ta vie s'écoulera paisiblement.$z$,$z$Seek not that the things which happen should happen as you wish; but wish the things which happen to be as they are, and you will have a tranquil flow of life.$z$,97),
($z$Marc Aurèle$z$,$z$Pensées$z$,$z$livre VIII$z$,$z$Ne te trouble pas en pensant à toute ta vie.$z$,$z$Do not disturb thyself by thinking of the whole of thy life.$z$,98)
) as v(a,w,r,f,e,s) on conflict (author,fr) do nothing;

-- Mise à jour 2026-12-02 : citation du jour au hasard parmi celles non utilisées (ni prévues) depuis 365 jours ;
-- sinon la moins récemment utilisée. Statistiques pour le dashboard admin.
create or replace function public.edu_quote_today() returns jsonb language plpgsql security definer set search_path=public as $$
declare d date := public.z_edu_day(); q public.edu_quotes;
begin
  select eq.* into q from public.edu_quote_daily x join public.edu_quotes eq on eq.id=x.quote_id where x.day=d and eq.active;
  if not found then
    perform pg_advisory_xact_lock(884201);
    select eq.* into q from public.edu_quote_daily x join public.edu_quotes eq on eq.id=x.quote_id where x.day=d and eq.active;
    if not found then
      select eq.* into q from public.edu_quotes eq
        where eq.active and not exists (select 1 from public.edu_quote_daily x where x.quote_id=eq.id and x.day between d-365 and d+365 and x.day<>d)
        order by random() limit 1;
      if q.id is null then
        select eq.* into q from public.edu_quotes eq where eq.active
          order by coalesce((select max(x.day) from public.edu_quote_daily x where x.quote_id=eq.id and x.day<=d), date '1900-01-01'), random() limit 1;
      end if;
      if q.id is null then return null; end if;
      insert into public.edu_quote_daily(day,quote_id,set_by) values (d,q.id,'auto')
        on conflict (day) do update set quote_id=excluded.quote_id, set_by='auto', set_at=now();
    end if;
  end if;
  return public.z_edu_qjson(q) || jsonb_build_object('day',d,'next_at',(((d+1)::timestamp + time '08:00') at time zone 'America/Port-au-Prince'));
end $$;

create or replace function public.edu_quote_admin_stats() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare n int; used int;
begin
  if not public.is_admin() then raise exception 'denied'; end if;
  select count(*) into n from public.edu_quotes where active;
  select count(distinct quote_id) into used from public.edu_quote_daily where day between public.z_edu_day()-365 and public.z_edu_day()+365;
  return jsonb_build_object('active',n,'used_year',used,'free',greatest(n-used,0),'needed',365);
end $$;
grant execute on function public.edu_quote_admin_stats() to authenticated;
revoke execute on function public.edu_quote_admin_stats() from anon, public;

-- Toutes les citations actives, publiques (page Edu « Toutes les citations »)
create or replace function public.edu_quote_all() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(public.z_edu_qjson(q) order by q.sort,q.id),'[]'::jsonb) from public.edu_quotes q where q.active $$;
grant execute on function public.edu_quote_all() to anon, authenticated;

-- Explications (affichées au survol / au toucher) : colonnes + RPC (z_edu_qjson renvoie 'ex' et 'exen' ; edu_quote_admin_save accepte 'ex' / 'exen')
alter table public.edu_quotes add column if not exists explain_fr text, add column if not exists explain_en text;
-- (corps de z_edu_qjson et edu_quote_admin_save : voir la migration "edu_quote_explain" appliquée dans Supabase)
