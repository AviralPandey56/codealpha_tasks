const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./server');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp(':memory:');
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(() => {
  if (server) server.close();
});

test('Social Media flow: register, post, comment, like, follow, profile', async () => {
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'maya_dev',
      displayName: 'Maya Lin',
      email: 'maya@test.com',
      password: 'password123'
    })
  });
  assert.equal(regRes.status, 201);
  const { token } = await regRes.json();

  // Create post
  const postRes = await fetch(`${baseUrl}/api/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ content: 'Hello PulseNet!' })
  });
  assert.equal(postRes.status, 201);
  const { post } = await postRes.json();
  assert.equal(post.content, 'Hello PulseNet!');

  // Like post
  const likeRes = await fetch(`${baseUrl}/api/posts/${post.id}/like`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const likeData = await likeRes.json();
  assert.equal(likeData.liked, true);
  assert.equal(likeData.like_count, 1);

  // Comment on post
  const commentRes = await fetch(`${baseUrl}/api/posts/${post.id}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ content: 'First comment!' })
  });
  assert.equal(commentRes.status, 201);

  // Follow seeded user @alex
  const followRes = await fetch(`${baseUrl}/api/users/alex/follow`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const followData = await followRes.json();
  assert.equal(followData.following, true);

  // Check profile
  const profRes = await fetch(`${baseUrl}/api/users/maya_dev`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const { profile } = await profRes.json();
  assert.equal(profile.posts_count, 1);
  assert.equal(profile.following_count, 1);
});
