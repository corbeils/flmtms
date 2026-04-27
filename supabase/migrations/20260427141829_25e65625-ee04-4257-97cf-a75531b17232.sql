
-- Public bucket for SOP inline content images (rendered in <img> tags inside SOP rich text)
insert into storage.buckets (id, name, public)
values ('sop-content', 'sop-content', true)
on conflict (id) do nothing;

-- Admins can upload/update/delete inline images
create policy "Admins upload sop content images"
on storage.objects for insert to authenticated
with check (bucket_id = 'sop-content' and has_role(auth.uid(), 'admin'::app_role));

create policy "Admins update sop content images"
on storage.objects for update to authenticated
using (bucket_id = 'sop-content' and has_role(auth.uid(), 'admin'::app_role));

create policy "Admins delete sop content images"
on storage.objects for delete to authenticated
using (bucket_id = 'sop-content' and has_role(auth.uid(), 'admin'::app_role));

-- Public can read (bucket is public, but be explicit for clarity)
create policy "Public read sop content images"
on storage.objects for select to public
using (bucket_id = 'sop-content');
