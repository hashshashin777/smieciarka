CREATE OR REPLACE FUNCTION listing_settings.with_rules(values_in jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ select '{"radarProfiles":5,"radarRange":50,"radarHistory":50,"radarLive":1,"maxExtensions":3,"restoreDays":7,"photoCount":5,"photoMB":5,"titleLimit":80,"descriptionLimit":1000,"postGapSeconds":60,"streetPhoto":1,"giveawayPhoto":1,"confirmAfterHours":4,"confirmMeters":200,"confirmValidHours":2,"voteAgeHours":24,"guestVotes":0,"hideUnconfirmed":0,"highlightConfirmed":1,"searchKm":5,"duplicateMeters":50,"duplicateHours":6,"privacyMeters":300,"publishKm":10,"clusterPins":1,"showDistance":1,"warnLimit":3,"hideReports":3,"firstHours":24,"repeatDays":7,"firstReview":0,"spamFilter":1,"listingLinks":1,"guestLinks":1,"wordFilter":1,"bookingOn":1,"bookingHours":24,"bookingLimit":3,"bookingReply":12,"bookingAuto":1,"missLimit":3,"missDays":7,"radarDaily":10,"radarKm":3,"radarPlaces":5,"radarPhrases":10,"radarGroup":1,"radarNew":1,"radarChanges":1,"adEvery":10,"adFull":0,"adDaily":2,"adGap":15,"adBoard":1,"adMap":0,"adChat":0}'::jsonb||values_in $function$
;
CREATE OR REPLACE FUNCTION public.listing_settings_save(expected_revision integer, proposed jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare next_revision integer;
begin
 if not exists(select 1 from listing_settings.editors where user_id=auth.uid()) then
  raise insufficient_privilege using message='Settings editor required';
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=21 and not proposed ?| array['maxExtensions','restoreDays','photoCount','photoMB','titleLimit','descriptionLimit','postGapSeconds','streetPhoto','giveawayPhoto','confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed','searchKm','duplicateMeters','duplicateHours','privacyMeters','publishKm','clusterPins','showDistance','warnLimit','hideReports','firstHours','repeatDays','firstReview','spamFilter','listingLinks','guestLinks','wordFilter','bookingOn','bookingHours','bookingLimit','bookingReply','bookingAuto','missLimit','missDays','radarDaily','radarKm','radarPlaces','radarPhrases','radarGroup','radarNew','radarChanges','adEvery','adFull','adDaily','adGap','adBoard','adMap','adChat'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=30 and not proposed ?| array['confirmAfterHours','confirmMeters','confirmValidHours','voteAgeHours','guestVotes','hideUnconfirmed','highlightConfirmed'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=37 and not proposed ?| array['searchKm'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=44 and not proposed ?| array['warnLimit'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=53 and not proposed ?| array['bookingOn'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=60 and not proposed ?| array['radarDaily'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=67 and not proposed ?| array['adEvery'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if (select count(*) from jsonb_object_keys(proposed))=74 and not proposed ?| array['radarProfiles','radarRange','radarHistory','radarLive'] then
   proposed:= (select listing_settings.with_rules(settings) from listing_settings.config where singleton)||proposed;
 end if;
 if jsonb_typeof(proposed) is distinct from 'object' or
 (select count(*) from jsonb_object_keys(proposed)) <> 78
 or exists(select from (values ('autoExpireHours',1,72),
('autoExpireOddamDays',1,60),
('extensionHours',1,24),
('boardDays',1,60),
('reminderHours',1,72),
('expiringWindowHours',1,168),
('guestDaily',1,50),
('accountDaily',1,100),
('guestActive',1,50),
('accountActive',1,200),
('voteThreshold',2,10),
('reportDaily',1,100),
('radiusKm',1,100),
('markers',10,100),
('messageLength',10,1000),
('messagesMinute',1,60),
('quietStart',0,23),
('quietEnd',0,23),
('alertMinutes',1,180),
('bannerIntervalSeconds',5,60),
('adPauseSeconds',0,120),
('maxExtensions',0,10),
('restoreDays',1,90),
('photoCount',1,15),
('photoMB',1,5),
('titleLimit',30,150),
('descriptionLimit',100,5000),
('postGapSeconds',0,600),
('streetPhoto',0,1),
('giveawayPhoto',0,1),
('confirmAfterHours',1,24),
('confirmMeters',50,1000),
('confirmValidHours',1,12),
('voteAgeHours',0,168),
('guestVotes',0,1),
('hideUnconfirmed',0,1),
('highlightConfirmed',0,1),
('searchKm',1,50),
('duplicateMeters',10,500),
('duplicateHours',1,48),
('privacyMeters',100,2000),
('publishKm',1,100),
('clusterPins',0,1),
('showDistance',0,1),
('warnLimit',1,10),
('hideReports',2,20),
('firstHours',1,168),
('repeatDays',1,90),
('firstReview',0,1),
('spamFilter',0,1),
('listingLinks',0,1),
('guestLinks',0,1),
('wordFilter',0,1),
('bookingOn',0,1),
('bookingHours',1,168),
('bookingLimit',1,20),
('bookingReply',1,72),
('bookingAuto',0,1),
('missLimit',1,10),
('missDays',1,90),
('radarDaily',1,100),
('radarProfiles',1,10),
('radarRange',1,50),
('radarHistory',0,200),
('radarLive',0,1),
('radarKm',1,50),
('radarPlaces',1,20),
('radarPhrases',1,50),
('radarGroup',0,1),
('radarNew',0,1),
('radarChanges',0,1),
('adEvery',1,100),
('adFull',0,1),
('adDaily',1,10),
('adGap',1,1440),
('adBoard',0,1),
('adMap',0,1),
('adChat',0,1)) as bounds(k,lo,hi)
 where jsonb_typeof(proposed->k) is distinct from 'number' or (proposed->>k) !~ '^[0-9]+$' or (proposed->>k)::int not between lo and hi)
 then raise invalid_parameter_value using message='Invalid settings'; end if;
 update listing_settings.config set settings=proposed,revision=revision+1
 where singleton and revision=expected_revision returning revision into next_revision;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 return public.listing_settings_read();
end $function$
;
