CREATE POLICY "Employees edit own pending unavailability" ON public.profile_unavailabilities FOR UPDATE TO authenticated
USING (user_id = auth.uid() AND status = 'pending')
WITH CHECK (user_id = auth.uid() AND status = 'pending' AND reviewed_by IS NULL);